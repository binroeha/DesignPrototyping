using UnityEngine;

/// <summary>
/// 땅에 박혀 있는 나무나 건물. 세계가 너무 많이 기울거나 세게 흔들리면 뿌리째 뽑혀 굴러다닌다.
/// 박혀 있는 동안에는 세계(키네마틱 몸체)의 일부라서 함께 돈다.
/// minTilt가 0보다 크면 건물: 그 각도 이상 기울어야만 무너질 수 있다 (흔들수록 빨리 무너진다).
/// </summary>
public class Uprootable : MonoBehaviour
{
    public float uprootTilt = 60f;
    public float mass = 3f;
    public float minTilt;
    public bool Rooted { get; private set; } = true;
    float quakeDelay;

    void Awake() => quakeDelay = Random.Range(0.1f, 1.6f);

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
            if (world.TiltAngle < minTilt) return;
            // 최소 기울기를 넘으면 1~2초 안에 무너진다. 더 기울이거나 흔들면 더 빨리.
            float chance = 0.01f + (world.TiltAngle - minTilt) * 0.0015f;
            if (world.Quaking) chance += 0.03f;
            if (world.AngularSpeed > 90f) chance += 0.03f;
            if (Random.value < chance) Uproot();
            return;
        }

        bool tooTilted = world.TiltAngle > uprootTilt;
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
