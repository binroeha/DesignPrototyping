using UnityEngine;

/// <summary>
/// 땅에 박혀 있는 나무나 건물. 세계가 너무 많이 기울거나 세게 흔들리면 뿌리째 뽑혀 굴러다닌다.
/// 박혀 있는 동안에는 세계(키네마틱 몸체)의 일부라서 함께 돈다.
/// minTilt가 0보다 크면 건물: 그 각도에 닿으면 1초 안의 무작위 시간 뒤에 무너진다. 나무는 uprootTilt(10°)에서 같은 식으로 뽑힌다.
/// </summary>
public class Uprootable : MonoBehaviour
{
    public float uprootTilt = 60f;
    public float mass = 3f;
    public float minTilt;
    public bool Rooted { get; private set; } = true;
    float quakeDelay;
    /// <summary>기준 기울기를 넘긴 뒤 실제로 뽑히기까지 기다리는 시간(0~1초 중 무작위). 음수면 아직 넘기지 않았다.</summary>
    float tiltTimer = -1f;
    const float MaxTiltDelay = 1f;

    void Awake() => quakeDelay = Random.Range(0.1f, 1.6f);

    /// <summary>기준 기울기를 넘기면 1초 안의 무작위 시간 뒤에 반드시 뽑힌다 (우르르 시차를 두고).</summary>
    bool TiltedLongEnough(bool over)
    {
        if (tiltTimer < 0f)
        {
            if (!over) return false;
            tiltTimer = Random.Range(0f, MaxTiltDelay);
        }
        tiltTimer -= Time.fixedDeltaTime;
        return tiltTimer <= 0f;
    }

    void FixedUpdate()
    {
        if (!Rooted) return;
        var world = CubeWorld.Instance;
        if (world == null) return;

        // 지진이 나면 무엇이든 반드시 뽑힌다 (조금씩 시차를 두고 우르르).
        if (world.Quaking && world.QuakeAge > quakeDelay)
        {
            Uproot();
            return;
        }

        if (minTilt > 0f)
        {
            // 정해진 각도에 닿으면 1초 안에 무너진다.
            if (TiltedLongEnough(world.TiltAngle >= minTilt)) Uproot();
            return;
        }

        bool tooTilted = TiltedLongEnough(world.TiltAngle > uprootTilt);
        bool tooFast = world.AngularSpeed > 320f;
        bool quake = world.Quaking && Random.value < 0.006f;
        if (tooTilted || tooFast || quake) Uproot();
    }

    public void Uproot()
    {
        if (!Rooted) return;
        Rooted = false;
        var world = CubeWorld.Instance;
        Vector3 velocity = world.Body.GetPointVelocity(transform.position);
        transform.SetParent(world.PropsRoot, true);
        var body = gameObject.AddComponent<Rigidbody>();
        body.mass = mass;
        body.interpolation = RigidbodyInterpolation.Interpolate;
        body.collisionDetectionMode = CollisionDetectionMode.ContinuousSpeculative;
        body.angularDamping = 0.4f;
        body.linearVelocity = velocity;
        // 뽑히는 순간 살짝 튀어 오른다.
        body.AddForce(world.WorldUp * 1.5f, ForceMode.VelocityChange);
    }
}
