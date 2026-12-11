using UnityEngine;

/// <summary>
/// 태양이 떨어질 때 쓰는 극적인 효과: 불꽃(스파크), 불덩이 폭발, 잠깐 번쩍이는 불빛.
/// 모두 스스로 움직이다 사라지는 가벼운 오브젝트라 물리와 부딪치지 않는다.
/// </summary>
public static class Fx
{
    static readonly Color[] HotColors =
    {
        new Color(1f, 0.98f, 0.85f), new Color(1f, 0.86f, 0.35f), new Color(1f, 0.6f, 0.15f), new Color(1f, 0.35f, 0.08f),
    };

    static Material[] sparkMaterials;

    /// <summary>불꽃 알갱이용 둥근 빛 재질 (색마다 하나씩 만들어 같이 쓴다).</summary>
    static Material SparkMaterial(int index)
    {
        if (sparkMaterials == null || sparkMaterials[0] == null)
        {
            sparkMaterials = new Material[HotColors.Length];
            for (int i = 0; i < HotColors.Length; i++)
            {
                sparkMaterials[i] = CubeWorld.Instance.NewGlowMaterial();
                Color c = HotColors[i];
                c.a = 0.9f;
                sparkMaterials[i].SetColor("_TintColor", c);
            }
        }
        return sparkMaterials[index];
    }

    /// <summary>사방으로 튀는 불꽃. 카메라를 바라보는 둥근 빛 알갱이라 네모나게 보이지 않는다.</summary>
    public static void Sparks(Vector3 position, int count, float speed, float size = 1f, Vector3 bias = default)
    {
        var world = CubeWorld.Instance;
        for (int i = 0; i < count; i++)
        {
            var go = GameObject.CreatePrimitive(PrimitiveType.Quad);
            Object.Destroy(go.GetComponent<Collider>());
            go.name = "Spark";
            go.transform.SetParent(world.PropsRoot, false);
            go.transform.position = position + Random.insideUnitSphere * 0.15f * size;
            var r = go.GetComponent<MeshRenderer>();
            r.sharedMaterial = SparkMaterial(Random.Range(0, HotColors.Length));
            r.shadowCastingMode = UnityEngine.Rendering.ShadowCastingMode.Off;
            var spark = go.AddComponent<Spark>();
            spark.velocity = (Random.onUnitSphere + bias).normalized * speed * Random.Range(0.35f, 1.1f);
            spark.life = Random.Range(0.5f, 1.3f);
            spark.thickness = Random.Range(0.04f, 0.08f) * size;
        }
    }

    /// <summary>순간 부풀었다 사그라드는 불덩이 + 주변을 비추는 불빛.</summary>
    public static void Fireball(Vector3 position, float radius, float life = 1.1f)
    {
        var world = CubeWorld.Instance;
        var go = new GameObject("Fireball");
        go.transform.SetParent(world.PropsRoot, false);
        go.transform.position = position;
        var ball = go.AddComponent<FireballFx>();
        ball.radius = radius;
        ball.life = life;
    }
}

public class Spark : MonoBehaviour
{
    public Vector3 velocity;
    public float life = 1f;
    public float thickness = 0.04f;
    float age;

    void Update()
    {
        float dt = Time.deltaTime;
        age += dt;
        velocity += Physics.gravity * 0.35f * dt;
        velocity *= Mathf.Exp(-dt * 1.6f);
        transform.position += velocity * dt;
        float k = 1f - age / life;
        if (k <= 0f) { Destroy(gameObject); return; }
        var cam = Camera.main;
        if (cam != null) transform.rotation = cam.transform.rotation;
        transform.localScale = Vector3.one * thickness * 6f * k;
    }
}

public class FireballFx : MonoBehaviour
{
    public float radius = 2f;
    public float life = 1.1f;
    float age;
    Transform core, halo;
    Material coreMat, haloMat;
    Light flare;

    void Start()
    {
        var world = CubeWorld.Instance;
        core = GameObject.CreatePrimitive(PrimitiveType.Sphere).transform;
        Destroy(core.GetComponent<Collider>());
        core.SetParent(transform, false);
        coreMat = new Material(world.Unlit(Color.white));
        var coreRenderer = core.GetComponent<MeshRenderer>();
        coreRenderer.sharedMaterial = coreMat;
        coreRenderer.shadowCastingMode = UnityEngine.Rendering.ShadowCastingMode.Off;

        halo = GameObject.CreatePrimitive(PrimitiveType.Quad).transform;
        Destroy(halo.GetComponent<Collider>());
        halo.SetParent(transform, false);
        haloMat = world.NewGlowMaterial();
        var haloRenderer = halo.GetComponent<MeshRenderer>();
        haloRenderer.sharedMaterial = haloMat;
        haloRenderer.shadowCastingMode = UnityEngine.Rendering.ShadowCastingMode.Off;

        flare = gameObject.AddComponent<Light>();
        flare.type = LightType.Point;
        flare.color = new Color(1f, 0.62f, 0.25f);
        flare.range = radius * 5f;
        Update();
    }

    void Update()
    {
        age += Time.deltaTime;
        float t = age / life;
        if (t >= 1f) { Destroy(gameObject); return; }
        // 확 부풀었다가 (처음 15%) 천천히 꺼진다
        float grow = 1f - Mathf.Pow(1f - Mathf.Clamp01(t / 0.15f), 3f);
        float fade = 1f - Mathf.SmoothStep(0f, 1f, t);
        Color hot = t < 0.2f ? Color.Lerp(Color.white, new Color(1f, 0.8f, 0.3f), t / 0.2f)
                             : Color.Lerp(new Color(1f, 0.8f, 0.3f), new Color(0.75f, 0.12f, 0.05f), (t - 0.2f) / 0.8f);
        core.localScale = Vector3.one * radius * 0.9f * grow * Mathf.Lerp(1f, 0.25f, t);
        coreMat.color = hot;
        var cam = Camera.main;
        if (cam != null) halo.rotation = cam.transform.rotation;
        halo.localScale = Vector3.one * radius * 3.2f * grow;
        Color glow = hot;
        glow.a = 0.75f * fade;
        haloMat.SetColor("_TintColor", glow);
        flare.intensity = 9f * fade;
    }

    void OnDestroy()
    {
        if (coreMat) Destroy(coreMat);
        if (haloMat) Destroy(haloMat);
    }
}

/// <summary>
/// 떨어지는 태양: 불꽃을 흘리며 깜빡이다가, 땅(무엇이든)에 세게 부딪치면 크게 폭발하고 불씨만 남아 타오른다.
/// </summary>
public class FallingSun : MonoBehaviour
{
    public bool Impacted { get; private set; }
    Material mat;
    Material glowMat;
    Transform glow;
    float trail;
    float impactTime;

    void Start()
    {
        mat = GetComponent<MeshRenderer>().sharedMaterial;
        glow = transform.Find("SunGlow");
        if (glow) glowMat = glow.GetComponent<MeshRenderer>().sharedMaterial;
    }

    void Update()
    {
        float flicker = 0.5f + 0.5f * Mathf.Sin(Time.time * 47f) * Mathf.Sin(Time.time * 13f);
        if (!Impacted)
        {
            // 떨어지는 동안: 하얗게 이글거리며 불꽃 꼬리를 끈다.
            mat.color = Color.Lerp(new Color(1f, 0.55f, 0.15f), new Color(1f, 0.97f, 0.85f), flicker);
            SetGlow(Color.Lerp(new Color(1f, 0.45f, 0.1f), new Color(1f, 0.85f, 0.5f), flicker), 0.55f, 4.5f);
            trail += Time.deltaTime * 70f;
            if (trail >= 1f)
            {
                int n = Mathf.FloorToInt(trail);
                trail -= n;
                Fx.Sparks(transform.position, n, 2.2f, 0.8f);
            }
            return;
        }
        // 부딪친 뒤: 붉은 불씨로 식어 가며 이따금 불티가 튄다.
        float cool = Mathf.Clamp01((Time.time - impactTime) / 6f);
        mat.color = Color.Lerp(new Color(1f, 0.45f, 0.12f), new Color(0.35f, 0.06f, 0.03f), cool) * Mathf.Lerp(1f, 0.85f, flicker);
        SetGlow(new Color(1f, 0.3f, 0.08f), Mathf.Lerp(0.5f, 0.12f, cool) * Mathf.Lerp(0.7f, 1f, flicker), 3f);
        if (Random.value < Mathf.Lerp(0.5f, 0.04f, cool)) Fx.Sparks(transform.position, 2, 1.8f, 0.6f, Vector3.up);
    }

    void SetGlow(Color color, float alpha, float size)
    {
        if (!glowMat) return;
        color.a = alpha;
        glowMat.SetColor("_TintColor", color);
        glow.localScale = Vector3.one * size;
    }

    float lastScrape;

    void OnCollisionEnter(Collision collision)
    {
        if (Impacted || collision.relativeVelocity.magnitude < 2f) return;
        var world0 = CubeWorld.Instance;
        if (!world0.IsGround(collision.collider))
        {
            // 탑 같은 데 스치면 불꽃만 튄다. 진짜 폭발은 땅에 떨어질 때.
            if (Time.time - lastScrape > 0.2f)
            {
                lastScrape = Time.time;
                Vector3 p = collision.contactCount > 0 ? collision.GetContact(0).point : transform.position;
                Fx.Sparks(p, 35, 5f, 1f);
            }
            return;
        }
        Impacted = true;
        impactTime = Time.time;
        Vector3 at = collision.contactCount > 0 ? collision.GetContact(0).point : transform.position;
        var world = CubeWorld.Instance;
        float s = Mathf.Sqrt(CubeWorld.Scale);
        Fx.Fireball(at, 2.4f * s, 1.6f);
        Fx.Sparks(at, 160, 9f * s, 1.3f, world.WorldUp * 0.6f);
        world.Flash(new Color(1f, 0.75f, 0.45f), 0.7f);
        world.Shake(1.4f);
    }
}
