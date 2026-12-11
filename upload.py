import argparse
import glob
import math
import os
import queue
import re
import sys
import threading
import time
from pathlib import Path

from httpx import HTTPError
from postgrest.exceptions import APIError
import serial
from dotenv import load_dotenv
from supabase import create_client

BAUD_RATE = 9600
SERIAL_READ_TIMEOUT_SECONDS = 0.1
RECONNECT_DELAY_SECONDS = 1.0
DEVICE_STATE_POLL_SECONDS = 1.0
# 아두이노는 보내는 중에 들어온 글자를 놓칠 수 있어서, 바뀌지 않아도 가끔 다시 보낸다.
POWER_RESEND_SECONDS = 5.0
DEVICE_ID = "lamp-01"  # src/product.ts의 DEVICE_ID와 같아야 한다.
DEFAULT_BLUETOOTH_PORT = "/dev/cu.BT04-A"
# 맥에서 블루투스 시리얼 모듈(HC-05/06 호환)이 잡히는 포트 이름들.
BLUETOOTH_PORT_PATTERNS = (
    "/dev/cu.BT04*",
    "/dev/cu.HC-0*",
    "/dev/cu.JDY*",
)
PROJECT_DIR = Path(__file__).resolve().parent
# CoolTerm의 Capture to Text File로 저장되는 파일. (Python이 블루투스 포트를 직접 못 잡는 맥용)
DEFAULT_CAPTURE_FILE = PROJECT_DIR / "bt_capture.txt"
ENV_FILES = (PROJECT_DIR / ".env", PROJECT_DIR / "viola.env")


def parse_tilt_deviation(line: str) -> int | float | None:
    deviation = re.search(
        r"\bdev:\s*([-+]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[-+]?\d+)?)",
        line,
        re.IGNORECASE,
    )
    if deviation:
        raw_value = deviation.group(1)
    else:
        raw_value = line.rsplit(",", maxsplit=1)[-1].strip()
    try:
        value = float(raw_value)
    except ValueError:
        return None

    if not math.isfinite(value):
        return None
    return int(value) if value.is_integer() else value


def main() -> int:
    parser = argparse.ArgumentParser(
        description=(
            "Read calibrated MPU tilt deviation from an Arduino over Bluetooth, insert it into "
            "Supabase, and send the web power switch back to the Arduino."
        )
    )
    parser.add_argument(
        "--port",
        default=DEFAULT_BLUETOOTH_PORT,
        help=f"Bluetooth serial port (default: {DEFAULT_BLUETOOTH_PORT})",
    )
    parser.add_argument(
        "--capture",
        nargs="?",
        const=str(DEFAULT_CAPTURE_FILE),
        metavar="FILE",
        help=(
            "Read the lines CoolTerm captures to a text file instead of opening the port "
            f"(default file: {DEFAULT_CAPTURE_FILE.name}). The power switch is not sent in this mode."
        ),
    )
    args = parser.parse_args()

    for env_file in ENV_FILES:
        if env_file.is_file():
            load_dotenv(env_file)

    supabase_url = os.getenv("VITE_SUPABASE_URL")
    supabase_key = os.getenv("VITE_SUPABASE_ANON_KEY")
    if not supabase_url or not supabase_key:
        print(
            "Missing VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY in .env or viola.env",
            file=sys.stderr,
        )
        return 1

    client = create_client(supabase_url, supabase_key)
    if args.capture:
        return run_capture(Path(args.capture), client)

    power_sync = PowerSync(client)
    print(f"Reading {args.port} at {BAUD_RATE} baud. Press Ctrl+C to stop.")

    # 블루투스가 끊겨도 꺼지지 않고, 다시 잡히면 이어서 올린다.
    waiting = False
    try:
        while True:
            port = resolve_port(args.port)
            if port is None:
                if not waiting:
                    print(
                        "Bluetooth module not found. Pair it in System Settings → Bluetooth. Waiting…",
                        file=sys.stderr,
                    )
                    waiting = True
                time.sleep(RECONNECT_DELAY_SECONDS)
                continue

            if waiting or port != args.port:
                print(f"Connected to {port}.")
            waiting = False
            try:
                run_session(port, client, power_sync)
            except (serial.SerialException, OSError) as error:
                print(f"Serial port error: {error}. Reconnecting…", file=sys.stderr)
                time.sleep(RECONNECT_DELAY_SECONDS)
    except KeyboardInterrupt:
        print("\nStopped.")
        return 0


def upload_value(client, value: int | float) -> None:
    try:
        client.table("readings").insert({"value": value}).execute()
    except (APIError, HTTPError) as error:
        # 네트워크가 잠깐 끊겨도 멈추지 않고 다음 값부터 다시 올린다.
        print(f"Supabase upload failed: {error}", file=sys.stderr)
        time.sleep(RECONNECT_DELAY_SECONDS)
        return
    print(f"Uploaded latest calibrated tilt: {value}°")


def run_capture(path: Path, client) -> int:
    """CoolTerm이 파일에 덧붙이는 줄을 따라 읽으며, 그때그때 가장 최근 값만 올린다."""
    print(f"Following {path}. Start CoolTerm → Connection → Capture to Text File. Press Ctrl+C to stop.")
    handle = None
    position = 0
    pending = ""
    waiting = False
    try:
        while True:
            if handle is None:
                if not path.is_file():
                    if not waiting:
                        print("Capture file not found yet. Waiting…", file=sys.stderr)
                        waiting = True
                    time.sleep(RECONNECT_DELAY_SECONDS)
                    continue
                handle = path.open("r", encoding="utf-8", errors="replace")
                handle.seek(0, os.SEEK_END)  # 예전에 저장된 줄은 다시 올리지 않는다.
                position = handle.tell()
                pending = ""
                waiting = False
                print(f"Reading new lines from {path}.")

            try:
                size = path.stat().st_size
            except FileNotFoundError:
                handle.close()
                handle = None
                continue
            if size < position:
                # CoolTerm이 파일을 새로 만들었으면 처음부터 다시 따라간다.
                handle.seek(0)

            chunk = handle.read()
            position = handle.tell()
            if not chunk:
                time.sleep(SERIAL_READ_TIMEOUT_SECONDS)
                continue

            pending += chunk.replace("\r", "\n")
            *lines, pending = pending.split("\n")
            latest = None
            for line in lines:
                line = line.strip()
                if not line or line.startswith("#"):
                    continue
                value = parse_tilt_deviation(line)
                if value is not None:
                    latest = value
            if latest is not None:
                upload_value(client, latest)
    except KeyboardInterrupt:
        print("\nStopped.")
        return 0
    finally:
        if handle is not None:
            handle.close()


def resolve_port(requested: str) -> str | None:
    """요청한 포트가 없으면 다른 블루투스 시리얼 모듈 포트를 찾는다. USB 포트는 쓰지 않는다."""
    if Path(requested).exists():
        return requested
    candidates = sorted(
        port for pattern in BLUETOOTH_PORT_PATTERNS for port in glob.glob(pattern)
    )
    return candidates[0] if candidates else None


class PowerSync:
    """웹의 전원 스위치(device_state.led_on)를 읽어 바뀔 때만 아두이노로 ON/OFF를 보낸다."""

    def __init__(self, client) -> None:
        self.client = client
        self.enabled = True
        self.sent: bool | None = None
        self.next_poll = 0.0
        self.sent_at = 0.0

    def reset(self) -> None:
        # 새로 연결되면 현재 상태를 한 번 다시 보낸다.
        self.sent = None
        self.next_poll = 0.0

    def poll(self, arduino) -> None:
        if not self.enabled or time.monotonic() < self.next_poll:
            return
        self.next_poll = time.monotonic() + DEVICE_STATE_POLL_SECONDS
        try:
            result = (
                self.client.table("device_state")
                .select("led_on")
                .eq("device_id", DEVICE_ID)
                .maybe_single()
                .execute()
            )
        except APIError as error:
            if getattr(error, "code", None) == "PGRST205":
                print("device_state table not found; power switch sync is off.", file=sys.stderr)
                self.enabled = False
            else:
                print(f"Could not read device_state: {error}", file=sys.stderr)
            return
        except HTTPError as error:
            print(f"Could not read device_state: {error}", file=sys.stderr)
            return

        data = getattr(result, "data", None) if result is not None else None
        if not data or not isinstance(data.get("led_on"), bool):
            return
        led_on = data["led_on"]
        if led_on == self.sent and time.monotonic() - self.sent_at < POWER_RESEND_SECONDS:
            return
        changed = led_on != self.sent
        arduino.write(b"ON\r\n" if led_on else b"OFF\r\n")
        self.sent = led_on
        self.sent_at = time.monotonic()
        if changed:
            print(f"Sent power {'ON' if led_on else 'OFF'} to Arduino.")


def run_session(port: str, client, power_sync: PowerSync) -> None:
    """포트가 연결된 동안 읽고 올린다. 연결이 끊기면 SerialException/OSError를 던진다."""
    with serial.Serial(port, BAUD_RATE, timeout=SERIAL_READ_TIMEOUT_SECONDS) as arduino:
        latest_value: queue.Queue[int | float] = queue.Queue(maxsize=1)
        reader_errors: queue.Queue[Exception] = queue.Queue()
        stop_reader = threading.Event()

        def read_serial() -> None:
            try:
                while not stop_reader.is_set():
                    line = arduino.readline().decode("utf-8", errors="replace").strip()
                    if not line:
                        continue

                    value = parse_tilt_deviation(line)
                    if value is None:
                        print("Skipped a serial line without a numeric tilt value.", file=sys.stderr)
                        continue

                    try:
                        latest_value.put_nowait(value)
                    except queue.Full:
                        try:
                            latest_value.get_nowait()
                        except queue.Empty:
                            pass
                        latest_value.put_nowait(value)
            except (serial.SerialException, OSError) as error:
                reader_errors.put(error)

        reader = threading.Thread(target=read_serial, daemon=True)
        reader.start()
        power_sync.reset()
        try:
            while True:
                try:
                    error = reader_errors.get_nowait()
                except queue.Empty:
                    pass
                else:
                    raise error

                power_sync.poll(arduino)

                try:
                    value = latest_value.get(timeout=SERIAL_READ_TIMEOUT_SECONDS)
                except queue.Empty:
                    continue

                upload_value(client, value)
        finally:
            stop_reader.set()
            reader.join(timeout=1)


if __name__ == "__main__":
    raise SystemExit(main())
