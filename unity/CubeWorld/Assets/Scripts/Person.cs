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

    public bool IsFallen => state != State.Walking;

    void Awake()
    {
        body = GetComponent<Rigidbody>();
        baseSpeed = Random.Range(0.45f, 0.8f);
        calmNeeded = Random.Range(0.6f, 1.6f);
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
        bool worldCalm = !world.ZeroG && !world.Quaking && world.TiltAngle < 20f && world.AngularSpeed < 120f;

        switch (state)
        {
            case State.Walking:
                if (!worldCalm || !grounded || uprightAngle > 35f || body.linearVelocity.magnitude > 5f)
                {
                    state = State.Tumbling;
                    calmTime = 0f;
                    break;
                }
                Walk(world, up, dt);
                break;

            case State.Tumbling:
                bool still = body.linearVelocity.magnitude < 0.5f && body.angularVelocity.magnitude < 2f;
                calmTime = worldCalm && grounded && still ? calmTime + dt : 0f;
                if (calmTime > calmNeeded)
                {
                    state = State.Recovering;
                    recoverStarted = Time.time;
                    body.AddForce(up * 2.4f, ForceMode.VelocityChange); // 폴짝 뛰며 일어난다.
                }
                break;

            case State.Recovering:
                if (!worldCalm)
                {
                    state = State.Tumbling;
                    calmTime = 0f;
                    break;
                }
                Vector3 axis = Vector3.Cross(transform.up, up);
                body.AddTorque(axis * 40f - body.angularVelocity * 4f, ForceMode.Acceleration);
                if (uprightAngle < 8f && grounded)
                {
                    state = State.Walking;
                    body.angularVelocity = Vector3.zero;
                    idleUntil = Time.time + Random.Range(0.3f, 1.2f);
                    PickTarget();
                }
                else if (Time.time - recoverStarted > 2.5f)
                {
                    state = State.Tumbling;
                    calmTime = 0f;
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

    void Walk(CubeWorld world, Vector3 up, float dt)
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

        Vector3 planar = Vector3.ProjectOnPlane(body.linearVelocity, up);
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
