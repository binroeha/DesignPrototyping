using UnityEngine;

/// <summary>
/// 체스말처럼 생긴 작은 인간.
/// 세계가 평온하면 걸어 다니고, 기울거나 흔들리면 굴러다니다가, 잠잠해지면 다시 일어난다.
/// </summary>
[RequireComponent(typeof(Rigidbody))]
public class Person : MonoBehaviour
{
    enum State { Walking, Tumbling, Recovering }

    public Transform visual;

    Rigidbody body;
    State state = State.Tumbling; // 하늘에서 떨어지며 시작하므로 착지 후 일어선다.
    Vector3 targetLocal;
    float idleUntil;
    float baseSpeed;
    float calmTime;
    float recoverStarted;
    float bobPhase;
    float calmNeeded;
    float airTime;

    public bool IsFallen => state != State.Walking;

    void Awake()
    {
        body = GetComponent<Rigidbody>();
        baseSpeed = Random.Range(0.45f, 0.8f);
        calmNeeded = Random.Range(0.1f, 0.35f);
        bobPhase = Random.value * 10f;
    }

    void Start() => PickTarget();

    void FixedUpdate()
    {
        var world = CubeWorld.Instance;
        if (world == null) return;
        float dt = Time.fixedDeltaTime;
        Vector3 up = world.WorldUp;
        float uprightAngle = Vector3.Angle(transform.up, up);
        bool grounded = Physics.Raycast(body.worldCenterOfMass, -up, 0.45f, ~0, QueryTriggerInteraction.Ignore);
        // 바닥이 움직이며 실어 나르는 속도는 빼고, 바닥에 대해 얼마나 빨리 움직이는지만 본다.
        Vector3 relVel = body.linearVelocity - world.GroundVelocityAt(body.position);
        float relSpeed = relVel.magnitude;
        // 서 있을 수 있는 세상인가: 흔들리는 건 버티고, 26° 넘게 기울거나 무중력·지진일 때만 넘어진다. (세게 흔들면 몸이 날아가 알아서 넘어진다)
        bool worldCalm = !world.ZeroG && !world.Quaking && world.TiltAngle < 26f;

        Vector3 groundVel = world.GroundVelocityAt(body.position);

        switch (state)
        {
            case State.Walking:
                // 바닥이 출렁여 잠깐 뜨는 건 버티고, 한참 떠 있어야 넘어진 것으로 본다.
                airTime = grounded ? 0f : airTime + dt;
                if (!worldCalm || airTime > 0.7f || uprightAngle > 65f || relSpeed > 10f)
                {
                    state = State.Tumbling;
                    calmTime = 0f;
                    break;
                }
                Walk(world, up, dt, groundVel);
                if (grounded)
                {
                    // 서 있는 동안은 바닥을 꽉 디디고 함께 움직인다: 웬만큼 흔들어도 튕겨 나가지 않는다.
                    Vector3 v = body.linearVelocity;
                    float lift = Vector3.Dot(v - groundVel, up);
                    if (lift > 0f) body.linearVelocity = v - up * lift;
                    body.AddForce(-up * 18f, ForceMode.Acceleration);
                }
                break;

            case State.Tumbling:
                // 바닥에 닿기만 하면 구르는 중에도 버둥거리며 곧바로 일어나려 한다.
                if (worldCalm && grounded)
                {
                    body.angularVelocity *= Mathf.Max(0f, 1f - 8f * dt);
                    body.AddForce(-Vector3.ProjectOnPlane(relVel, up) * 4f, ForceMode.Acceleration);
                    calmTime += dt;
                }
                else calmTime = 0f;
                if (calmTime > calmNeeded)
                {
                    state = State.Recovering;
                    recoverStarted = Time.time;
                    body.angularVelocity *= 0.2f;
                    body.AddForce(up * 1.2f, ForceMode.VelocityChange); // 폴짝 뛰며 일어난다.
                }
                break;

            case State.Recovering:
                if (!worldCalm)
                {
                    state = State.Tumbling;
                    calmTime = 0f;
                    break;
                }
                // 스스로 몸을 돌려 똑바로 선다. 거꾸로 뒤집혀 있어도 옆으로 돌아 일어난다.
                Quaternion upright = uprightAngle > 170f
                    ? Quaternion.AngleAxis(90f, transform.right) * body.rotation
                    : Quaternion.FromToRotation(transform.up, up) * body.rotation;
                body.MoveRotation(Quaternion.Slerp(body.rotation, upright, Mathf.Min(1f, dt * 12f)));
                body.angularVelocity *= 0.5f;
                if (uprightAngle < 15f)
                {
                    state = State.Walking;
                    airTime = 0f;
                    body.angularVelocity = Vector3.zero;
                    idleUntil = Time.time + Random.Range(0.1f, 0.4f);
                    PickTarget();
                }
                else if (Time.time - recoverStarted > 1.0f)
                {
                    // 실패하면 쉬지 않고 바로 다시 시도한다.
                    state = State.Tumbling;
                    calmTime = calmNeeded;
                }
                break;
        }

        // 걸을 때만 통통 튀는 걸음걸이
        if (visual != null)
        {
            float planar = Vector3.ProjectOnPlane(body.linearVelocity, up).magnitude;
            if (state == State.Walking && planar > 0.1f)
            {
                bobPhase += dt * (8f + planar * 10f);
                visual.localPosition = new Vector3(0f, Mathf.Abs(Mathf.Sin(bobPhase)) * 0.05f, 0f);
                visual.localRotation = Quaternion.Euler(0f, 0f, Mathf.Sin(bobPhase) * 6f);
            }
            else
            {
                visual.localPosition = Vector3.Lerp(visual.localPosition, Vector3.zero, dt * 10f);
                visual.localRotation = Quaternion.Slerp(visual.localRotation, Quaternion.identity, dt * 10f);
            }
        }
    }

    void Walk(CubeWorld world, Vector3 up, float dt, Vector3 groundVel)
    {
        // 치울 잔해나 바벨탑 문이 있으면 그리로 간다.
        var civ = world.Civ;
        Vector3 goal = Vector3.zero;
        bool hasGoal = civ != null && civ.TryGetGoal(this, body.position, out goal);
        Vector3 target = hasGoal ? goal : world.WorldRoot.TransformPoint(targetLocal);
        Vector3 toTarget = Vector3.ProjectOnPlane(target - body.position, up);
        Vector3 desired = Vector3.zero;

        if (hasGoal)
        {
            if (civ.TryReach(this, body.position)) return;   // 탑에 들어갔다
            // 할 일이 있으면 서둘러 걷는다. (세상이 커질수록 길이 머니 조금 더 빨리)
            // 모일 자리에 도착했으면 제자리에서 기다린다.
            if (toTarget.magnitude > 0.15f)
                desired = toTarget.normalized * baseSpeed * (civ.TowerOpen ? 3.4f : 2.8f + world.SunLevel) * Mathf.Sqrt(CubeWorld.Scale);
        }
        else if (Time.time >= idleUntil)
        {
            if (toTarget.magnitude < 0.25f)
            {
                idleUntil = Time.time + Random.Range(0.5f, 3f);
                PickTarget();
            }
            else
            {
                // 인조 태양이 밝을수록 신나서 빨리 뛰어다닌다.
                float speed = baseSpeed * (1f + world.SunLevel * 1.4f);
                desired = toTarget.normalized * speed;
            }
        }

        // 바닥 위에서의 속도로 걷는다 (바닥이 움직이면 그만큼 함께 실려 간다).
        Vector3 planar = Vector3.ProjectOnPlane(body.linearVelocity - groundVel, up);
        body.AddForce((desired - planar) * 6f, ForceMode.Acceleration);

        // 똑바로 선 채로 가는 방향을 바라본다.
        Vector3 facing = desired.sqrMagnitude > 0.01f ? desired : Vector3.ProjectOnPlane(transform.forward, up);
        if (facing.sqrMagnitude > 0.0001f)
        {
            Quaternion look = Quaternion.LookRotation(facing.normalized, up);
            body.MoveRotation(Quaternion.Slerp(body.rotation, look, dt * 8f));
        }
        body.angularVelocity = Vector3.zero;
    }

    void PickTarget()
    {
        float r = CubeWorld.Half - 0.7f;
        targetLocal = new Vector3(Random.Range(-r, r), CubeWorld.GroundTop + 0.32f, Random.Range(-r, r));
    }

    /// <summary>무중력이 켜질 때 살짝 띄워 보낸다.</summary>
    public void Nudge()
    {
        state = State.Tumbling;
        calmTime = 0f;
        body.AddForce(Random.onUnitSphere * 0.8f + Vector3.up * 0.6f, ForceMode.VelocityChange);
        body.AddTorque(Random.onUnitSphere * 3f, ForceMode.VelocityChange);
    }
}
