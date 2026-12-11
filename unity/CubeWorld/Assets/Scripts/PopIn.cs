using System.Collections.Generic;
using UnityEngine;

/// <summary>
/// 땅에서 작은 티끌이 반짝이다가 갑자기 '확' 커지며 건물이 생겨나는 연출.
/// 모델의 기준점(피벗)이 바닥 가운데라서 땅에서 솟아오르듯 커진다.
/// 다 자랄 때까지는 무너지지 않고(Uprootable 꺼둠) 충돌도 하지 않는다.
/// </summary>
public class PopIn : MonoBehaviour
{
    public float delay;
    public float speckTime = 0.5f;
    public float growTime = 0.38f;
    public System.Action onDone;
    public bool quiet;      // 길처럼 납작한 것: 흙먼지 없이 조용히 펼쳐진다.

    Vector3 fullScale;
    float startTime;
    Transform speck;
    bool growing;
    Uprootable uprootable;
    readonly List<Collider> colliders = new();

    public bool Done { get; private set; }

    void Awake()
    {
        fullScale = transform.localScale;
        transform.localScale = Vector3.zero;
        startTime = Time.time;
        uprootable = GetComponent<Uprootable>();
        if (uprootable) uprootable.enabled = false;
        GetComponentsInChildren(colliders);
        foreach (var c in colliders) c.enabled = false;
        SetRenderers(false);
    }

    void Update()
    {
        float t = Time.time - startTime - delay;
        if (t < 0f) return;

        if (t < speckTime)
        {
            // 티끌: 땅 위에서 작게 반짝인다.
            if (speck == null) speck = MakeSpeck();
            float pulse = 0.09f + 0.04f * Mathf.Sin(t * 38f);
            speck.localScale = Vector3.one * pulse * Mathf.Clamp01(t / 0.12f);
            return;
        }

        if (!growing)
        {
            growing = true;
            if (speck != null) Destroy(speck.gameObject);
            SetRenderers(true);
            foreach (var c in colliders) if (c) c.enabled = true;
            if (!quiet) Puff();
        }

        float k = Mathf.Clamp01((t - speckTime) / growTime);
        transform.localScale = fullScale * Mathf.Max(0.001f, EaseOutBack(k));
        if (k >= 1f)
        {
            transform.localScale = fullScale;
            Done = true;
            if (uprootable) uprootable.enabled = true;
            onDone?.Invoke();
            Destroy(this);
        }
    }

    // 끝에서 살짝 넘쳤다가 돌아오는 곡선 → '확' 커지는 느낌
    static float EaseOutBack(float x)
    {
        const float c1 = 2.2f;
        const float c3 = c1 + 1f;
        return 1f + c3 * Mathf.Pow(x - 1f, 3f) + c1 * Mathf.Pow(x - 1f, 2f);
    }

    void SetRenderers(bool on)
    {
        foreach (var r in GetComponentsInChildren<Renderer>()) r.enabled = on;
    }

    Transform MakeSpeck()
    {
        var world = CubeWorld.Instance;
        var go = GameObject.CreatePrimitive(PrimitiveType.Sphere);
        Destroy(go.GetComponent<Collider>());
        go.name = "Speck";
        go.transform.SetParent(transform.parent, false);
        go.transform.localPosition = transform.localPosition + Vector3.up * 0.08f;
        go.GetComponent<MeshRenderer>().sharedMaterial = world.Unlit(new Color(1f, 0.95f, 0.75f));
        return go.transform;
    }

    // 커지는 순간 흙먼지가 사방으로 퍼진다.
    void Puff()
    {
        var world = CubeWorld.Instance;
        Material dust = world.Mat(new Color(0.86f, 0.78f, 0.66f));
        for (int i = 0; i < 8; i++)
        {
            var go = GameObject.CreatePrimitive(PrimitiveType.Sphere);
            Destroy(go.GetComponent<Collider>());
            go.name = "Dust";
            go.transform.SetParent(transform.parent, false);
            go.transform.localPosition = transform.localPosition + Vector3.up * 0.06f;
            go.GetComponent<MeshRenderer>().sharedMaterial = dust;
            float a = i / 8f * Mathf.PI * 2f + Random.Range(-0.3f, 0.3f);
            var puff = go.AddComponent<DustPuff>();
            puff.velocity = new Vector3(Mathf.Cos(a), Random.Range(0.25f, 0.6f), Mathf.Sin(a)) * Random.Range(1.2f, 2f);
            puff.size = Random.Range(0.12f, 0.2f) * Mathf.Clamp(fullScale.x, 0.8f, 1.6f);
        }
    }
}

/// <summary>퍼지면서 작아지다 사라지는 흙먼지 한 덩이.</summary>
public class DustPuff : MonoBehaviour
{
    public Vector3 velocity;
    public float size = 0.15f;
    const float Life = 0.55f;
    float age;

    void Update()
    {
        age += Time.deltaTime;
        velocity *= Mathf.Exp(-Time.deltaTime * 5f);
        transform.localPosition += velocity * Time.deltaTime;
        float k = age / Life;
        transform.localScale = Vector3.one * size * (1f + k) * (1f - k);
        if (age >= Life) Destroy(gameObject);
    }
}

/// <summary>치울 때: 작아지며 사라진다.</summary>
public class PopOut : MonoBehaviour
{
    public float delay;
    const float Duration = 0.45f;
    Vector3 startScale;
    float startTime;

    void Start()
    {
        startScale = transform.localScale;
        startTime = Time.time;
    }

    void Update()
    {
        float t = (Time.time - startTime - delay) / Duration;
        if (t < 0f) return;
        transform.localScale = startScale * Mathf.Max(0f, 1f - t * t);
        if (t >= 1f) Destroy(gameObject);
    }
}

/// <summary>폭발로 튕겨 나간 조각: 무중력 우주에서 계속 날아가며 돈다.</summary>
public class Flyer : MonoBehaviour
{
    public Vector3 velocity;
    public Vector3 spin;
    /// <summary>속도가 줄어드는 정도. 크면 금방 멈춰 그 자리에 떠 있다.</summary>
    public float drag = 0.15f;
    /// <summary>회전이 줄어드는 정도. 0이면 계속 같은 속도로 돈다.</summary>
    public float spinDrag;
    /// <summary>이 시간이 지나면 사라진다. 0 이하면 시간으로는 사라지지 않는다.</summary>
    public float life = 25f;
    /// <summary>느려져도 이 속도 밑으로는 줄지 않는다 (계속 바깥으로 흘러간다).</summary>
    public float cruise;
    /// <summary>세계 가운데에서 이만큼 멀어지면 지운다 (0이면 안 지움).</summary>
    public float maxDistance;
    float age;

    void Update()
    {
        float dt = Time.deltaTime;
        age += dt;
        Vector3 slowed = velocity * Mathf.Exp(-dt * drag);
        float speed = velocity.magnitude;
        velocity = cruise > 0f && slowed.magnitude < cruise && speed > 0.0001f
            ? velocity / speed * Mathf.Min(speed, cruise)
            : slowed;
        if (spinDrag > 0f) spin *= Mathf.Exp(-dt * spinDrag);
        transform.position += velocity * dt;
        transform.Rotate(spin * Mathf.Rad2Deg * dt, Space.World);
        if (life > 0f && age > life) { Destroy(gameObject); return; }
        if (maxDistance > 0f)
        {
            var world = CubeWorld.Instance;
            if (world != null && (transform.position - world.WorldRoot.position).sqrMagnitude > maxDistance * maxDistance)
                Destroy(gameObject);
        }
    }
}
