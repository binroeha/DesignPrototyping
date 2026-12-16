using System.Collections.Generic;
using System.Globalization;
using UnityEngine;
using UnityEngine.Rendering;
using UnityEngine.Scripting;

/// <summary>
/// 상자 속 세계.
/// 유리 큐브(제품 가운데의 네모난 상자) 안에 평원, 나무, 바위, 체스말 인간들이 있다.
/// 센서 기울기에 따라 세계 전체(키네마틱 몸체)가 돌아가고,
/// 중력은 그대로라서 안의 것들이 미끄러지고 구르며 난장판이 된다.
/// 화면 드래그·스크롤은 카메라만 움직인다 (세계 회전, 태양 밝기, 중력에는 영향 없음).
///
/// 웹 페이지는 unityInstance.SendMessage("CubeWorld", 메서드, 값)으로 아래 [Preserve] 메서드를 부른다.
/// </summary>
public class CubeWorld : MonoBehaviour
{
    // ---------- 에디터에서 연결하는 참조 (CubeWorldSetup이 자동으로 채움) ----------
    public Material opaqueMaterial;
    public Material glassMaterial;
    public Material sunMaterial;
    public Material glowMaterial;
    public Camera mainCamera;
    public Light keyLight;

    // ---------- 크기 ----------
    // 세상 크기 배율: 인류가 한 단계 진화할 때마다 15%씩 커진다. 안의 물체 크기는 그대로.
    public static float Scale { get; private set; } = 1f;
    public static float Size => 8f * Scale;             // 큐브 안쪽 한 변
    public static float Half => Size / 2f;
    public static float GroundTop => -2.2f * Scale;     // 잔디 윗면 높이 (세계 좌표 기준)
    float targetScale = 1f;
    public float TargetScale => targetScale;
    public bool Growing => !Mathf.Approximately(Scale, targetScale);
    const float WallThickness = 1.5f;           // 빠르게 돌아도 뚫고 나가지 않도록 두껍게

    // ---------- 센서 ----------
    // 센서 dev 값(앞으로 +, 뒤로 -, 단위: 도)을 세계 회전으로 바꾼다.
    // 앞으로 기울였을 때 세계의 위쪽이 화면 쪽으로 오도록 -1. 방향이 반대면 1로 바꾼다.
    const float SensorSign = -1f;
    const float SensorScale = 1.2f;
    // 태양 밝기 곡선은 Arduino 스케치와 같게 맞춘다 (HOLD_ZONE 6°, MAX_DEV 60°, GAMMA 1.8).
    const float SunMinTilt = 6f;
    const float SunMaxTilt = 60f;
    const float SunGamma = 1.8f;

    const int MaxPeople = 60;
    const int MaxTrees = 24;
    /// <summary>처음 심어져 있는 나무 수. 시대마다 같은 수의 건물을 짓는다.</summary>
    public const int InitialTrees = 6;
    const int MaxRocks = 30;
    // 바위는 인간과 부딪치지 않는다 (인간이 바위를 지나쳐 걸어갈 수 있게).
    public const int RockLayer = 8;
    public const int PersonLayer = 9;

    public static CubeWorld Instance { get; private set; }
    public Rigidbody Body { get; private set; }
    public Transform WorldRoot { get; private set; }
    public Transform PropsRoot { get; private set; }
    public Vector3 WorldUp => WorldRoot.up;
    public float TiltAngle { get; private set; }
    public float AngularSpeed { get; private set; }
    public float SunLevel { get; private set; }
    public bool ZeroG { get; private set; }
    public bool Quaking => Time.time < quakeUntil;
    /// <summary>지금 지진이 시작된 지 몇 초 지났나</summary>
    public float QuakeAge => Time.time - quakeStarted;
    public bool SunImpacted => SunFallen && sun.TryGetComponent<FallingSun>(out var f) && f.Impacted;
    public bool SunFallen { get; private set; }
    public bool Exploded { get; private set; }
    public bool Escaping { get; private set; }
    public Transform RootedRoot => rootedRoot;
    public IReadOnlyList<Person> People => people;
    public Civilization Civ => civilization;
    Vector3 SunHome => new Vector3(0f, Half - 0.75f, 0f);
    // 크기가 바뀔 때 다시 배치하는 큐브 껍데기
    Transform dirt, grass, dirtBand;
    readonly List<(BoxCollider wall, int axis, int sign)> walls = new();
    readonly List<(GameObject pane, int axis, int sign)> panes = new();
    readonly List<(GameObject bar, int axis, int a, int b)> frameBars = new();
    readonly List<(Transform t, float nx, float nz, float lift)> decorations = new();
    readonly List<GameObject> flyers = new();
    bool groundShattered;
    // 폭발 조각과 인간은 번갈아 가며 절반은 화면 밖으로, 절반은 근처에 떠 있게 한다.
    bool flingNext;
    float flashUntil;
    float flashDuration = 0.45f;
    Color flashColor = Color.white;
    float quakeStarted;
    Texture2D glowTexture;
    public IReadOnlyList<Uprootable> Trees => trees;
    Civilization civilization;
    GameObject sunRope;
    readonly Dictionary<Color, Material> unlitMaterials = new();

    Transform rootedRoot;   // 땅에 박힌 나무 (세계와 함께 돈다)
    Transform sun;
    public Vector3 SunPosition => sun.position;
    Transform glow;
    Light sunLight;
    Material sunMat;
    Material glowMat;
    readonly List<Person> people = new();
    readonly List<Uprootable> trees = new();
    readonly List<Rigidbody> rocks = new();
    readonly Dictionary<Color, Material> materials = new();
    PhysicsMaterial personPhysics;
    PhysicsMaterial rockPhysics;

    bool sensorActive;
    float sensorTarget;
    float sensorAngle;
    float sensorVelocity;
    // 드래그·스크롤로 바꾸는 카메라 궤도 (세계에는 영향 없음)
    float orbitYaw;
    float orbitPitch;
    float orbitZoom = 1f;
    float cameraInputTime = -10f;
    const float MinZoom = 0.55f;
    const float MaxZoom = 1.8f;
    float quakeUntil;
    int cameraMode;
    Person followTarget;
    float reportTimer;
    bool paused;
    bool manualSun;        // 센서 없이 웹 페이지의 바로 밝기를 정하는 중
    float manualSunLevel;
    // 태양은 한 번 밝아지면 약 10초 유지하고, 더 밝아지지 않으면 천천히 꺼진다.
    const float SunHoldSeconds = 10f;
    const float SunFadeSeconds = 8f;
    const float SunRiseStep = 0.04f;   // 이만큼 더 밝아져야 '밝아졌다'로 친다 (센서 흔들림 무시)
    float sunHeld;
    float sunHoldUntil;
    float sunBaseline;

    static readonly Color[] PeopleColors =
    {
        Hex("#99d1fa"), Hex("#fd8da2"), Hex("#ffc94d"), Hex("#b9a7f0"),
        Hex("#8fdcc2"), Hex("#ffffff"), Hex("#336ca5"), Hex("#ff9a6b"),
    };
    static readonly Color[] FlowerColors = { Hex("#fd8da2"), Hex("#ffffff"), Hex("#ffc94d"), Hex("#b9a7f0") };
    static readonly Color[] RockColors = { Hex("#b9bcc4"), Hex("#a7a9b3"), Hex("#cfcfd6") };
    static readonly Color[] LeafColors = { Hex("#7fc77a"), Hex("#9bd57f"), Hex("#6dbb86") };

    // 태양 밝기(0~1)에 따른 색 단계: 밤 → 푸른 박명 → 일출·일몰(노을) → 황금빛 → 맑은 한낮
    static readonly float[] SunStops = { 0f, 0.12f, 0.26f, 0.44f, 0.68f, 1f };
    static readonly Color[] SkyRamp =
    {
        Hex("#0f1630"), Hex("#3d3466"), Hex("#ef9a62"), Hex("#ffc97a"), Hex("#f3ead6"), Hex("#b8daf6"),
    };
    // 큐브를 비추는 주광: 달빛(푸름) → 노을(주황) → 한낮의 흰 햇빛
    static readonly Color[] KeyLightRamp =
    {
        new Color(0.55f, 0.65f, 1f), new Color(0.78f, 0.62f, 0.80f), new Color(1f, 0.62f, 0.36f),
        new Color(1f, 0.80f, 0.54f), new Color(1f, 0.93f, 0.82f), new Color(1f, 0.99f, 0.97f),
    };
    // 그림자 쪽을 채우는 주변광: 밤엔 남색, 노을엔 따뜻하게, 낮엔 하늘빛이 도는 밝은 색
    static readonly Color[] AmbientRamp =
    {
        new Color(0.13f, 0.15f, 0.27f), new Color(0.24f, 0.20f, 0.33f), new Color(0.54f, 0.39f, 0.32f),
        new Color(0.60f, 0.48f, 0.37f), new Color(0.56f, 0.54f, 0.50f), new Color(0.46f, 0.50f, 0.56f),
    };
    // 태양 구: 꺼진 전구 → 붉은 주황 → 노랑 → 흰빛
    static readonly Color[] SunBallRamp =
    {
        Hex("#5b4a3c"), Hex("#ff7a3a"), Hex("#ff9f45"), Hex("#ffc760"), Hex("#fff0c8"), Hex("#fffdf6"),
    };
    static readonly Color[] SunGlowRamp =
    {
        new Color(1f, 0.55f, 0.25f), new Color(1f, 0.55f, 0.25f), new Color(1f, 0.62f, 0.28f),
        new Color(1f, 0.78f, 0.42f), new Color(1f, 0.92f, 0.72f), new Color(1f, 0.98f, 0.92f),
    };

    Transform starsRoot;
    readonly List<Transform> stars = new();
    readonly List<float> starSizes = new();

    // =====================================================================
    //  생명주기
    // =====================================================================

    void Awake()
    {
        Instance = this;
#if UNITY_WEBGL && !UNITY_EDITOR
        // 페이지 스크롤·키보드 입력을 빼앗지 않는다.
        WebGLInput.captureAllKeyboardInput = false;
#endif
        Application.targetFrameRate = 60;
        Time.fixedDeltaTime = 1f / 60f;
        Physics.gravity = new Vector3(0f, -9.81f, 0f);
        Physics.defaultSolverIterations = 12;
        Physics.defaultSolverVelocityIterations = 4;
        Physics.defaultMaxDepenetrationVelocity = 6f;

        QualitySettings.shadows = ShadowQuality.All;
        QualitySettings.shadowResolution = ShadowResolution.Medium;
        QualitySettings.shadowDistance = 30f;
        QualitySettings.antiAliasing = 4;

        RenderSettings.ambientMode = AmbientMode.Flat;
        RenderSettings.fog = false;

        personPhysics = new PhysicsMaterial("Person") { dynamicFriction = 0.6f, staticFriction = 0.7f, bounciness = 0.25f };
        rockPhysics = new PhysicsMaterial("Rock") { dynamicFriction = 0.7f, staticFriction = 0.8f, bounciness = 0.1f };

        Scale = 1f;
        targetScale = 1f;
        BuildStaticWorld();
        civilization = gameObject.AddComponent<Civilization>();
        Populate();
    }

    void Start() => WebBridge.Ready();

    void FixedUpdate()
    {
        float dt = Time.fixedDeltaTime;

        // 센서 값은 1초에 몇 번만 들어오므로 부드럽게 따라간다.
        sensorAngle = Mathf.SmoothDampAngle(sensorAngle, sensorActive ? sensorTarget : 0f, ref sensorVelocity, 0.07f, 900f, dt);

        // 세계 회전은 센서만 정한다. 화면 드래그는 카메라만 돌린다.
        Quaternion target = Quaternion.AngleAxis(sensorAngle * SensorSign * SensorScale, Vector3.right);
        Vector3 position = Vector3.zero;

        if (Quaking)
        {
            float k = Mathf.Clamp01((quakeUntil - Time.time) / 0.8f);
            float t = Time.time;
            position = new Vector3(Mathf.Sin(t * 31f), Mathf.Sin(t * 27f + 1.3f) * 0.6f, Mathf.Sin(t * 35f + 2.1f)) * 0.22f * k;
            target *= Quaternion.Euler(Mathf.Sin(t * 23f) * 6f * k, 0f, Mathf.Sin(t * 29f + 0.7f) * 6f * k);
        }

        // 한 스텝에 너무 많이 돌면 물체가 벽을 뚫으므로 제한한다.
        Quaternion next = Quaternion.RotateTowards(Body.rotation, target, 9f);
        AngularSpeed = Quaternion.Angle(Body.rotation, next) / dt;
        Body.MoveRotation(next);
        Body.MovePosition(Vector3.MoveTowards(Body.position, position, 0.4f));
        TiltAngle = Vector3.Angle(next * Vector3.up, Vector3.up);

        if (Escaping) PushToSpace();
    }

    /// <summary>무중력 탈출: 모두 깨진 천장 쪽으로 천천히 떠오른다.</summary>
    void PushToSpace()
    {
        Vector3 up = WorldUp;
        // 인간과 바위도 절반(짝수 번째)은 화면 밖 우주로 떠나고, 절반은 터진 자리 근처에 둥둥 떠 있다.
        for (int i = 0; i < people.Count; i++)
        {
            var person = people[i];
            if (!person || !person.gameObject.activeInHierarchy) continue;   // 탑 안에 있는 인간은 나온 뒤에 튕겨 나간다
            var body = person.GetComponent<Rigidbody>();
            if (i % 2 == 0) FlyAway(body, up, 0.22f, 0.9f, 4f);
            else Hover(body);
        }
        for (int i = 0; i < rocks.Count; i++)
        {
            var rock = rocks[i];
            if (!rock || !rock.gameObject.activeInHierarchy) continue;
            if (i % 2 == 0) FlyAway(rock, up, 0.25f, 0.6f, 4f);
            else Hover(rock);
        }
    }

    void FlyAway(Rigidbody body, Vector3 up, float lift, float push, float maxSpeed)
    {
        Vector3 outward = body.position - WorldRoot.position;
        if (outward.sqrMagnitude > FarAway * FarAway)
        {
            body.gameObject.SetActive(false);   // 화면 밖으로 멀리 나가면 끈다
            return;
        }
        outward = outward.sqrMagnitude < 0.0001f ? Random.onUnitSphere : outward.normalized;
        body.AddForce(up * lift + outward * push, ForceMode.Acceleration);
        if (body.linearVelocity.magnitude > maxSpeed) body.linearVelocity = body.linearVelocity.normalized * maxSpeed;
    }

    /// <summary>폭발 잔해·인간이 이만큼 멀어지면 지운다 (화면 밖).</summary>
    static float FarAway => Half * 7f;
    /// <summary>폭발에 튕겨 나간 인간·바위가 끝까지 유지하는 바깥쪽 흐름 속도</summary>
    readonly Dictionary<Rigidbody, float> hoverCruise = new();

    /// <summary>
    /// 처음 한 번은 폭발에 밀려 사방으로 튕겨 나가고, 차차 느려지되 저마다 다른 속도로
    /// 계속 바깥으로 흘러가다 화면 밖으로 멀어지면 사라진다.
    /// </summary>
    void Hover(Rigidbody body)
    {
        Vector3 offset = body.position - WorldRoot.position;
        if (!hoverCruise.TryGetValue(body, out float cruise))
        {
            Vector3 outward = offset.sqrMagnitude < 0.0001f ? Random.onUnitSphere : offset.normalized;
            outward = (outward + Random.insideUnitSphere * 0.5f + WorldUp * 0.3f).normalized;
            body.linearVelocity = outward * Random.Range(3.5f, 6f) * Mathf.Sqrt(Scale);
            body.angularVelocity = Random.insideUnitSphere * 4f;
            hoverCruise[body] = Random.Range(0.25f, 1.6f) * Mathf.Sqrt(Scale);
            return;
        }
        if (offset.sqrMagnitude > FarAway * FarAway)
        {
            body.gameObject.SetActive(false);   // 멀리 가면 끈다 (리셋 때 다시 정리된다)
            return;
        }
        Vector3 v = body.linearVelocity * Mathf.Exp(-Time.fixedDeltaTime * 0.7f);
        if (v.magnitude < cruise)
        {
            Vector3 dir = v.sqrMagnitude > 0.0001f ? v.normalized : offset.normalized;
            v = dir * cruise;
        }
        body.linearVelocity = v;
    }

    void Update()
    {
        if (paused) return;
        float dt = Time.deltaTime;

        // 세상이 커지는 중이면 껍데기를 다시 배치한다.
        if (Growing)
        {
            float oldGround = GroundTop;
            Scale = Mathf.Abs(Scale - targetScale) < 0.002f ? targetScale : Mathf.Lerp(Scale, targetScale, 1f - Mathf.Exp(-dt * 3f));
            LayoutShell(GroundTop - oldGround);
        }

        // 태양: 기울기가 클수록 밝아진다.
        // 웹 페이지에서 바를 끌어 정한 값이 있으면 그 값을 쓴다.
        float x = Mathf.Clamp01((TiltAngle - SunMinTilt) / (SunMaxTilt - SunMinTilt));
        float raw = manualSun ? manualSunLevel : Mathf.Pow(x, SunGamma);
        // 밝아지면 그 밝기를 10초 유지 → 그 사이 더 밝아지지 않으면 0까지 천천히 줄어든다.
        if (raw < sunBaseline) sunBaseline = raw;
        if (raw > sunBaseline + SunRiseStep && raw > sunHeld)
        {
            sunHeld = raw;
            sunBaseline = raw;
            sunHoldUntil = Time.time + SunHoldSeconds;
        }
        else if (Time.time > sunHoldUntil)
        {
            sunHeld = Mathf.MoveTowards(sunHeld, 0f, dt / SunFadeSeconds);
        }
        float targetLevel = SunFallen ? 0f : sunHeld;
        SunLevel = Mathf.Lerp(SunLevel, targetLevel, 1f - Mathf.Exp(-dt * 5f));
        ApplySun();
        // 빛을 2초 이상 이어서 쬐어야 황무지에 생명이 깨어난다. 중간에 꺼지면 처음부터 다시 센다.
        if (!Bloomed && !SunFallen && SunLevel > BloomAtSun)
        {
            litSeconds += dt;
            if (litSeconds >= BloomAfterSeconds) Bloom();
        }
        else litSeconds = 0f;

        if (!Exploded) ContainEscapees();

        reportTimer -= dt;
        if (reportTimer <= 0f)
        {
            reportTimer = 0.2f;
            Report();
        }
    }

    void LateUpdate()
    {
        if (mainCamera == null) return;
        Vector3 position;
        Vector3 lookAt;
        Vector3 orbitUp = Vector3.up;
        if (cameraMode == 2 && (followTarget == null || !followTarget)) followTarget = people.Count > 0 ? people[Random.Range(0, people.Count)] : null;

        if (cameraMode == 1)
        {
            position = new Vector3(0f, 21f, -5.5f) * Scale;
            lookAt = new Vector3(0f, -1f, 0f) * Scale;
        }
        else if (cameraMode == 2 && followTarget != null)
        {
            // 인간 시점: 고른 인간의 등 뒤 위쪽에서 따라간다.
            Transform p = followTarget.transform;
            Vector3 up = WorldUp;
            Vector3 back = Vector3.ProjectOnPlane(-p.forward, up);
            if (back.sqrMagnitude < 0.01f) back = Vector3.ProjectOnPlane(Vector3.back, up);
            position = p.position + back.normalized * 1.6f + up * 0.9f;
            lookAt = p.position + up * 0.2f;
            orbitUp = up;
        }
        else
        {
            // 큐브가 어느 방향으로 돌아도(모서리까지 약 6.9) 화면 안에 들어오는 거리
            lookAt = new Vector3(0f, -0.3f, 0f) * Scale;
            Vector3 offset = new Vector3(0f, 4.9f, -21.7f) * Scale; // 거리 약 22 (세상 크기에 맞춰 늘어남)
            // 세로로 긴 화면에서는 좌우가 잘리지 않도록 더 멀리 물러난다.
            float halfWidth = Mathf.Tan(18f * Mathf.Deg2Rad) * mainCamera.aspect;
            float needed = 7.4f * Scale / Mathf.Max(halfWidth, 0.01f);
            position = lookAt + offset.normalized * Mathf.Max(offset.magnitude, needed);
        }

        // 드래그·스크롤로 정한 궤도를 기본 시점 위에 얹는다.
        position = Orbit(lookAt, position, orbitUp);

        // 연출 줌인: 지금 보는 방향은 그대로 두고, 대상 쪽으로 천천히 다가간다.
        bool focusing = focusTarget != null && focusTarget;
        if (focusing)
        {
            Vector3 dir = (position - lookAt).normalized;
            lookAt = focusTarget.position + WorldUp * focusLift;
            position = lookAt + dir * focusDistance;
        }

        // 손으로 움직이는 동안에는 바로바로 따라오게 한다.
        float speed = Time.unscaledTime - cameraInputTime < 0.4f ? 14f : focusing ? 2.4f : 4f;
        float k = 1f - Mathf.Exp(-Time.deltaTime * speed);
        Transform cam = mainCamera.transform;
        cam.position = Vector3.Lerp(cam.position, position, k);
        Quaternion look = Quaternion.LookRotation(lookAt - cam.position, Vector3.up);
        cam.rotation = Quaternion.Slerp(cam.rotation, look, k * 1.5f);
        mainCamera.fieldOfView = Mathf.Lerp(mainCamera.fieldOfView, cameraMode == 2 ? 55f : 36f, k);

        if (glow != null) glow.rotation = cam.rotation;
    }

    Transform focusTarget;
    float focusDistance = 3f;
    float focusLift;

    /// <summary>연출용 줌인: target을 화면 가운데에 두고 distance까지 다가간다.</summary>
    public void FocusOn(Transform target, float distance, float lift)
    {
        focusTarget = target;
        focusDistance = distance;
        focusLift = lift;
    }

    public void ClearFocus() => focusTarget = null;

    /// <summary>기본 카메라 위치를 pivot 기준으로 좌우(yaw)·위아래(pitch)로 돌리고 거리(zoom)를 바꾼다.</summary>
    Vector3 Orbit(Vector3 pivot, Vector3 from, Vector3 up)
    {
        Vector3 offset = from - pivot;
        float distance = offset.magnitude * orbitZoom;
        Vector3 flat = Vector3.ProjectOnPlane(offset, up);
        if (flat.sqrMagnitude < 0.0001f) flat = Vector3.ProjectOnPlane(Vector3.back, up);
        float elevation = 90f - Vector3.Angle(offset, up);
        elevation = Mathf.Clamp(elevation + orbitPitch, -60f, 85f) * Mathf.Deg2Rad;
        Vector3 horizontal = Quaternion.AngleAxis(orbitYaw, up) * flat.normalized;
        Vector3 direction = horizontal * Mathf.Cos(elevation) + up * Mathf.Sin(elevation);
        return pivot + direction.normalized * distance;
    }

    // =====================================================================
    //  웹 페이지에서 부르는 명령
    // =====================================================================

    /// <summary>센서 기울기(도). 앞으로 +, 뒤로 -.</summary>
    [Preserve] public void SetTilt(float degrees)
    {
        sensorActive = true;
        sensorTarget = Mathf.Clamp(degrees, -120f, 120f);
    }

    /// <summary>센서 연결이 끊기면 원래 자세로 돌아간다.</summary>
    [Preserve] public void ClearTilt() => sensorActive = false;

    /// <summary>센서 없이 태양 밝기를 직접 정한다 (0~1). 세계는 기울이지 않는다.</summary>
    [Preserve] public void SetSunLevel(float level)
    {
        manualSun = true;
        manualSunLevel = Mathf.Clamp01(level);
    }

    /// <summary>수동 밝기를 끄고 다시 기울기(센서)로 밝기를 정한다.</summary>
    [Preserve] public void ClearSunLevel() => manualSun = false;

    /// <summary>"dx,dy" 화면 픽셀 이동량. 끌면 카메라가 큐브 주위를 돈다 (세계는 그대로).</summary>
    [Preserve] public void Drag(string delta)
    {
        string[] parts = delta.Split(',');
        if (parts.Length != 2) return;
        if (!float.TryParse(parts[0], NumberStyles.Float, CultureInfo.InvariantCulture, out float dx)) return;
        if (!float.TryParse(parts[1], NumberStyles.Float, CultureInfo.InvariantCulture, out float dy)) return;
        orbitYaw = Mathf.Repeat(orbitYaw + dx * 0.3f + 180f, 360f) - 180f;
        orbitPitch = Mathf.Clamp(orbitPitch + dy * 0.25f, -75f, 75f);
        cameraInputTime = Time.unscaledTime;
    }

    /// <summary>드래그가 끝났을 때. 카메라는 놓은 자리에 그대로 둔다.</summary>
    [Preserve] public void EndDrag() { }

    /// <summary>마우스 휠 이동량(픽셀). 아래로 굴리면 멀어지고 위로 굴리면 가까워진다.</summary>
    [Preserve] public void Zoom(float delta)
    {
        orbitZoom = Mathf.Clamp(orbitZoom * Mathf.Exp(delta * 0.0015f), MinZoom, MaxZoom);
        cameraInputTime = Time.unscaledTime;
    }

    [Preserve] public void AddPerson()
    {
        if (!Bloomed || people.Count >= MaxPeople) return;
        // 하늘(태양 근처)에서 떨어뜨린다.
        Vector3 local = RandomGroundPoint(0.3f);
        local.y = Half - 1.6f;
        SpawnPerson(local);
    }

    [Preserve] public void RemovePerson()
    {
        if (people.Count == 0) return;
        Person last = people[^1];
        people.RemoveAt(people.Count - 1);
        if (followTarget == last) followTarget = null;
        Destroy(last.gameObject);
    }

    [Preserve] public void PlantTree()
    {
        if (!Bloomed || trees.Count >= MaxTrees) return;
        SpawnTree(RandomGroundPoint(0.6f));
    }

    [Preserve] public void DropRock()
    {
        if (rocks.Count >= MaxRocks) return;
        Vector3 local = RandomGroundPoint(0.4f);
        local.y = Half - 1.4f;
        SpawnRock(local, Random.Range(0.45f, 0.8f));
    }

    /// <summary>지진: 땅에 박힌 나무와 건물이 모두 (조금씩 시차를 두고) 뽑혀 나간다.</summary>
    [Preserve] public void Earthquake() => Shake(2.6f);

    public void Shake(float seconds)
    {
        if (!Quaking) quakeStarted = Time.time;
        quakeUntil = Mathf.Max(quakeUntil, Time.time + seconds);
    }

    public bool IsGround(Collider c) => c.transform == grass || c.transform == dirt;

    public void Flash(Color color, float seconds)
    {
        flashColor = color;
        flashDuration = seconds;
        flashUntil = Time.time + seconds;
    }

    public Material NewGlowMaterial()
    {
        if (glowTexture == null) glowTexture = MeshFactory.GlowTexture();
        return new Material(glowMaterial) { mainTexture = glowTexture };
    }

    [Preserve] public void ToggleZeroG()
    {
        if (Escaping) return;   // 우주로 탈출하는 중에는 계속 무중력
        ZeroG = !ZeroG;
        Physics.gravity = ZeroG ? Vector3.zero : new Vector3(0f, -9.81f, 0f);
        if (!ZeroG) return;
        foreach (var person in people) person.Nudge();
        foreach (var rock in rocks)
        {
            rock.AddForce(Random.onUnitSphere * 0.6f + Vector3.up * 0.5f, ForceMode.VelocityChange);
            rock.AddTorque(Random.onUnitSphere * 2f, ForceMode.VelocityChange);
        }
    }

    /// <summary>정면 → 위 → 인간 시점 순서로 바꾼다.</summary>
    [Preserve] public void CycleCamera()
    {
        cameraMode = (cameraMode + 1) % 3;
        if (cameraMode == 2) followTarget = people.Count > 0 ? people[Random.Range(0, people.Count)] : null;
        if (cameraMode == 2 && followTarget == null) cameraMode = 0;
        Report();
    }

    /// <summary>난장판이 된 세계를 처음 상태로 되돌린다.</summary>
    [Preserve] public void ResetWorld()
    {
        foreach (var person in people) if (person) Destroy(person.gameObject);
        foreach (var tree in trees) if (tree) Destroy(tree.gameObject);
        foreach (var rock in rocks) if (rock) Destroy(rock.gameObject);
        people.Clear();
        trees.Clear();
        rocks.Clear();
        followTarget = null;

        civilization.ResetEra();
        RestoreSunAndFrame();
        targetScale = 1f;
        float oldGround = GroundTop;
        Scale = 1f;
        LayoutShell(GroundTop - oldGround);
        sunHeld = 0f;
        sunBaseline = 0f;
        sunHoldUntil = 0f;

        orbitYaw = 0f;
        orbitPitch = 0f;
        orbitZoom = 1f;
        quakeUntil = 0f;
        if (ZeroG) ToggleZeroG();
        // 센서가 기울어 있지 않으면 바로 똑바로 세운다.
        if (!sensorActive)
        {
            Body.position = Vector3.zero;
            Body.rotation = Quaternion.identity;
            WorldRoot.SetPositionAndRotation(Vector3.zero, Quaternion.identity);
        }
        Populate();
        Report();
    }

    /// <summary>화면에서 안 보일 때 멈춰서 CPU를 아낀다. 1: 멈춤, 0: 재개.</summary>
    [Preserve] public void SetPaused(int value)
    {
        paused = value != 0;
        Time.timeScale = paused ? 0f : 1f;
        if (mainCamera != null) mainCamera.enabled = !paused;
    }

    // =====================================================================
    //  세계 만들기
    // =====================================================================

    void BuildStaticWorld()
    {
        var world = new GameObject("World");
        WorldRoot = world.transform;
        Body = world.AddComponent<Rigidbody>();
        Body.isKinematic = true;
        Body.interpolation = RigidbodyInterpolation.Interpolate;

        PropsRoot = new GameObject("Props").transform;
        rootedRoot = new GameObject("RootedTrees").transform;
        rootedRoot.SetParent(WorldRoot, false);
        Physics.IgnoreLayerCollision(RockLayer, PersonLayer, true);

        // 땅: 흙층 + 잔디층 (테라리움처럼 단면이 보인다)
        // (위치와 크기는 LayoutShell에서 세상 크기에 맞춰 정한다)
        dirt = Box("Dirt", WorldRoot, Vector3.zero, Vector3.one, Hex("#d8b48a"), true).transform;
        grass = Box("Grass", WorldRoot, Vector3.zero, Vector3.one, Hex("#a8d98a"), true).transform;
        // 흙 속 줄무늬
        dirtBand = Box("DirtBand", WorldRoot, Vector3.zero, Vector3.one, Hex("#c49a6c"), false).transform;

        // 보이지 않는 두꺼운 벽 6개
        for (int axis = 0; axis < 3; axis++)
        {
            for (int sign = -1; sign <= 1; sign += 2)
            {
                var wall = new GameObject("Wall");
                wall.transform.SetParent(WorldRoot, false);
                walls.Add((wall.AddComponent<BoxCollider>(), axis, sign));
            }
        }

        // 유리: 여섯 면을 따로 만들어 천장만 깨질 수 있게 한다.
        for (int axis = 0; axis < 3; axis++)
        {
            for (int sign = -1; sign <= 1; sign += 2)
            {
                var pane = GameObject.CreatePrimitive(PrimitiveType.Cube);
                pane.name = "Glass";
                Destroy(pane.GetComponent<Collider>());
                pane.transform.SetParent(WorldRoot, false);
                var paneRenderer = pane.GetComponent<MeshRenderer>();
                paneRenderer.sharedMaterial = glassMaterial;
                paneRenderer.shadowCastingMode = ShadowCastingMode.Off;
                panes.Add((pane, axis, sign));
            }
        }

        // 모서리 프레임 12개
        Color frame = Hex("#f4f1ea");
        for (int axis = 0; axis < 3; axis++)
            for (int a = -1; a <= 1; a += 2)
                for (int b = -1; b <= 1; b += 2)
                    frameBars.Add((Box("Frame", WorldRoot, Vector3.zero, Vector3.one, frame, false), axis, a, b));

        // 태양: 천장 한가운데 매달려 있다.
        sun = GameObject.CreatePrimitive(PrimitiveType.Sphere).transform;
        sun.name = "Sun";
        sun.SetParent(WorldRoot, false);
        sun.localPosition = SunHome;
        sun.localScale = Vector3.one * 0.8f;
        sunMat = new Material(sunMaterial);
        var sunRenderer = sun.GetComponent<MeshRenderer>();
        sunRenderer.sharedMaterial = sunMat;
        sunRenderer.shadowCastingMode = ShadowCastingMode.Off;
        // 천장에 매다는 줄
        var rope = Box("SunRope", WorldRoot, new Vector3(0f, Half - 0.2f, 0f), new Vector3(0.05f, 0.4f, 0.05f), Hex("#99d1fa"), false);
        rope.GetComponent<MeshRenderer>().shadowCastingMode = ShadowCastingMode.Off;
        sunRope = rope;

        var lightObject = new GameObject("SunLight");
        lightObject.transform.SetParent(sun, false);
        lightObject.transform.localPosition = new Vector3(0f, -0.8f, 0f);
        sunLight = lightObject.AddComponent<Light>();
        sunLight.type = LightType.Point;
        sunLight.range = 14f;
        sunLight.color = Hex("#ffe2a8");
        // 상자 속에서 그림자를 드리우는 빛은 태양 하나뿐이다.
        sunLight.shadows = LightShadows.Soft;
        sunLight.shadowStrength = 0.6f;
        sunLight.shadowBias = 0.03f;
        sunLight.shadowNormalBias = 0.3f;
        sunLight.shadowNearPlane = 0.1f;
        if (keyLight != null) keyLight.shadows = LightShadows.None;

        glow = GameObject.CreatePrimitive(PrimitiveType.Quad).transform;
        glow.name = "SunGlow";
        Destroy(glow.GetComponent<Collider>());
        glow.SetParent(sun, false);
        glowMat = new Material(glowMaterial) { mainTexture = MeshFactory.GlowTexture() };
        var glowRenderer = glow.GetComponent<MeshRenderer>();
        glowRenderer.sharedMaterial = glowMat;
        glowRenderer.shadowCastingMode = ShadowCastingMode.Off;

        // 잔디 위 꽃과 풀 (장식이라 충돌하지 않는다)
        for (int i = 0; i < 46; i++)
        {
            // 위치는 큐브 크기에 대한 비율로 기억해 두었다가 세상이 커지면 같이 퍼진다.
            float nx = Random.Range(-1f, 1f), nz = Random.Range(-1f, 1f);
            if (i % 2 == 0)
            {
                var flower = Part(PrimitiveType.Sphere, WorldRoot, Vector3.zero, Vector3.one * 0.09f, FlowerColors[i / 2 % FlowerColors.Length]);
                flower.GetComponent<MeshRenderer>().shadowCastingMode = ShadowCastingMode.Off;
                decorations.Add((flower.transform, nx, nz, 0.05f));
            }
            else
            {
                var tuft = MeshPart("Tuft", WorldRoot, MeshFactory.Cone(), Vector3.zero, new Vector3(0.1f, Random.Range(0.14f, 0.24f), 0.1f), Hex("#8cc771"));
                tuft.GetComponent<MeshRenderer>().shadowCastingMode = ShadowCastingMode.Off;
                decorations.Add((tuft.transform, nx, nz, 0f));
            }
        }

        // 밤하늘의 별: 큐브 뒤쪽 멀리 흩뿌리고, 태양이 밝아지면 사라진다.
        starsRoot = new GameObject("Stars").transform;
        var starMat = new Material(sunMaterial) { color = Hex("#fff6e0") };
        for (int i = 0; i < 90; i++)
        {
            Vector3 dir = Random.onUnitSphere;
            if (dir.z < -0.2f) dir.z = -dir.z;      // 카메라 뒤쪽(-Z)에는 두지 않는다
            if (dir.y < -0.15f) dir.y = -dir.y * 0.5f;
            var star = GameObject.CreatePrimitive(PrimitiveType.Sphere).transform;
            Destroy(star.GetComponent<Collider>());
            star.name = "Star";
            star.SetParent(starsRoot, false);
            star.position = dir.normalized * Random.Range(38f, 55f);
            var starRenderer = star.GetComponent<MeshRenderer>();
            starRenderer.sharedMaterial = starMat;
            starRenderer.shadowCastingMode = ShadowCastingMode.Off;
            starRenderer.receiveShadows = false;
            stars.Add(star);
            starSizes.Add(Random.Range(0.12f, 0.32f));
        }

        LayoutShell(0f);
        ApplySun();
    }

    /// <summary>세상 크기(Scale)에 맞춰 땅·벽·유리·틀·태양·장식을 다시 놓는다. 물체 크기는 그대로.</summary>
    void LayoutShell(float groundShift)
    {
        float dirtTop = GroundTop - 0.22f;
        dirt.localPosition = new Vector3(0f, (-Half + dirtTop) / 2f, 0f);
        dirt.localScale = new Vector3(Size, dirtTop + Half, Size);
        grass.localPosition = new Vector3(0f, (dirtTop + GroundTop) / 2f, 0f);
        grass.localScale = new Vector3(Size, GroundTop - dirtTop, Size);
        dirtBand.localPosition = new Vector3(0f, -Half + 0.55f * Scale, 0f);
        dirtBand.localScale = new Vector3(Size + 0.002f, 0.18f, Size + 0.002f);

        foreach (var (wall, axis, sign) in walls)
        {
            Vector3 center = Vector3.zero;
            center[axis] = sign * (Half + WallThickness / 2f);
            Vector3 size = Vector3.one * (Size + WallThickness * 2f);
            size[axis] = WallThickness;
            wall.transform.localPosition = center;
            wall.size = size;
        }
        foreach (var (pane, axis, sign) in panes)
        {
            Vector3 center = Vector3.zero;
            center[axis] = sign * (Half + 0.01f);
            Vector3 size = Vector3.one * (Size + 0.02f);
            size[axis] = 0.02f;
            pane.transform.localPosition = center;
            pane.transform.localScale = size;
        }
        const float bar = 0.16f;
        foreach (var (go, axis, a, b) in frameBars)
        {
            Vector3 position = Vector3.zero;
            Vector3 size = Vector3.one * bar;
            int u = (axis + 1) % 3;
            int v = (axis + 2) % 3;
            position[u] = a * (Half + bar / 2f);
            position[v] = b * (Half + bar / 2f);
            size[axis] = Size + bar * 2f;
            go.transform.localPosition = position;
            go.transform.localScale = size;
        }
        if (!SunFallen) sun.localPosition = SunHome;
        sunRope.transform.localPosition = new Vector3(0f, Half - 0.2f, 0f);
        sunLight.range = 14f * Scale;
        QualitySettings.shadowDistance = 30f * Scale;
        if (starsRoot != null) starsRoot.localScale = Vector3.one * Scale;
        // 세상이 커지면 카메라도 멀어지므로 먼 별까지 보이게 한다.
        if (mainCamera != null) mainCamera.farClipPlane = 220f * Scale;
        float spread = Half - 0.3f;
        foreach (var (t, nx, nz, lift) in decorations)
            t.localPosition = new Vector3(nx * spread, GroundTop + lift, nz * spread);
        // 땅에 박힌 것(심은 나무 등)도 땅과 함께 내려간다.
        if (groundShift != 0f)
            foreach (Transform child in rootedRoot)
                child.localPosition += new Vector3(0f, groundShift, 0f);
    }

    /// <summary>사이버펑크 시대: 잔디 대신 어두운 금속 바닥, 흙 단면엔 네온 띠. 꽃과 풀은 사라진다.</summary>
    public void SetCyberGround(bool cyber)
    {
        grass.GetComponent<MeshRenderer>().sharedMaterial = Mat(cyber ? Hex("#23263a") : Hex("#a8d98a"));
        dirt.GetComponent<MeshRenderer>().sharedMaterial = Mat(cyber ? Hex("#2f3145") : Hex("#d8b48a"));
        dirtBand.GetComponent<MeshRenderer>().sharedMaterial = cyber ? Unlit(Hex("#ff4fd8")) : Mat(Hex("#c49a6c"));
        foreach (var (t, _, _, _) in decorations) t.gameObject.SetActive(!cyber);
    }

    /// <summary>다음 시대: 세상을 한 단계 키운다 (부드럽게).</summary>
    public void GrowTo(float scale) => targetScale = scale;

    /// <summary>처음에는 돌만 굴러다니는 황량한 황무지. 나무·풀·인간은 태양이 처음 켜질 때 생겨난다(Bloom).</summary>
    void Populate()
    {
        var occupied = new List<Vector4>();
        for (int i = 0; i < 5; i++) SpawnRock(RandomGroundPoint(0.5f, occupied) + Vector3.up * 0.3f, Random.Range(0.4f, 0.75f));
        SetBarren();
    }

    // ---------------------------------------------------------------------
    //  황무지 → 태양이 처음 켜지면 생명이 깨어난다
    // ---------------------------------------------------------------------
    static readonly Color BarrenColor = Hex("#cbb894");
    static readonly Color GrassColor = Hex("#a8d98a");
    const float BloomAtSun = 0.06f;
    const float BloomAfterSeconds = 2f;
    float litSeconds;
    public bool Bloomed { get; private set; }
    Coroutine bloomRoutine;
    readonly List<Coroutine> sprouts = new();
    Vector3[] decoScale;

    void SetBarren()
    {
        Bloomed = false;
        litSeconds = 0f;
        if (bloomRoutine != null) StopCoroutine(bloomRoutine);
        bloomRoutine = null;
        foreach (var c in sprouts) if (c != null) StopCoroutine(c);
        sprouts.Clear();
        if (decoScale == null)
        {
            decoScale = new Vector3[decorations.Count];
            for (int i = 0; i < decorations.Count; i++) decoScale[i] = decorations[i].t.localScale;
        }
        for (int i = 0; i < decorations.Count; i++) decorations[i].t.localScale = decoScale[i];
        grass.GetComponent<MeshRenderer>().sharedMaterial = Mat(BarrenColor);
        foreach (var (t, _, _, _) in decorations) t.gameObject.SetActive(false);
    }

    void Bloom()
    {
        if (Bloomed) return;
        Bloomed = true;
        bloomRoutine = StartCoroutine(BloomRoutine());
    }

    System.Collections.IEnumerator BloomRoutine()
    {
        // 땅이 누런 황무지에서 초록 잔디로 물든다.
        var ground = grass.GetComponent<MeshRenderer>();
        var tint = new Material(Mat(BarrenColor));
        ground.sharedMaterial = tint;

        // 돌이 있는 자리는 피해서 나무를 심는다.
        var occupied = new List<Vector4>();
        foreach (var rock in rocks)
            if (rock)
            {
                Vector3 local = WorldRoot.InverseTransformPoint(rock.position);
                occupied.Add(new Vector4(local.x, GroundTop, local.z, 0.5f));
            }
        for (int i = 0; i < InitialTrees; i++)
        {
            SpawnTree(RandomGroundPoint(0.7f, occupied));
            trees[^1].gameObject.AddComponent<PopIn>().delay = 0.35f + i * 0.18f;
        }
        // 꽃과 풀은 여기저기서 톡톡 돋아난다.
        for (int i = 0; i < decorations.Count; i++)
            sprouts.Add(StartCoroutine(Sprout(decorations[i].t, decoScale[i], 0.1f + Random.Range(0f, 1.2f))));

        float t = 0f, inkTime = 1.4f;
        while (t < inkTime)
        {
            t += Time.deltaTime;
            tint.color = Color.Lerp(BarrenColor, GrassColor, Mathf.SmoothStep(0f, 1f, t / inkTime));
            yield return null;
        }
        if (!civilization.BuildingEra) ground.sharedMaterial = Mat(GrassColor);
        Destroy(tint);

        // 마지막으로 인간들이 하늘에서 하나둘 내려온다.
        for (int i = 0; i < 10 && people.Count < MaxPeople; i++)
        {
            Vector3 local = RandomGroundPoint(0.3f);
            local.y = Half - 1.6f;
            SpawnPerson(local);
            yield return new WaitForSeconds(0.14f);
        }
        bloomRoutine = null;
    }

    System.Collections.IEnumerator Sprout(Transform t, Vector3 full, float delay)
    {
        t.localScale = Vector3.zero;
        t.gameObject.SetActive(true);
        yield return new WaitForSeconds(delay);
        float k = 0f;
        while (k < 1f)
        {
            k = Mathf.Min(1f, k + Time.deltaTime / 0.3f);
            // 살짝 튀어 오르듯 커진다.
            float s = 1f + Mathf.Sin(k * Mathf.PI) * 0.35f;
            t.localScale = full * (k * s);
            yield return null;
        }
        t.localScale = full;
    }

    void SpawnPerson(Vector3 local)
    {
        Color color = PeopleColors[Random.Range(0, PeopleColors.Length)];
        Color baseColor = Color.Lerp(color, Color.black, 0.18f);

        var go = new GameObject("Person");
        go.layer = PersonLayer;
        go.transform.SetParent(PropsRoot, false);
        go.transform.SetPositionAndRotation(WorldRoot.TransformPoint(local), WorldRoot.rotation * Quaternion.Euler(0f, Random.Range(0f, 360f), 0f));

        var capsule = go.AddComponent<CapsuleCollider>();
        capsule.height = 0.62f;
        capsule.radius = 0.16f;
        capsule.sharedMaterial = personPhysics;

        var body = go.AddComponent<Rigidbody>();
        body.mass = 1f;
        body.linearDamping = 0.05f;
        body.angularDamping = 0.3f;
        body.interpolation = RigidbodyInterpolation.Interpolate;
        body.collisionDetectionMode = CollisionDetectionMode.ContinuousSpeculative;
        // 무게중심을 받침대 쪽으로 낮춰 오뚝이처럼 선다.
        body.centerOfMass = new Vector3(0f, -0.12f, 0f);

        // 체스 폰 모양: 받침 → 몸통 → 목 장식 → 머리
        var visual = new GameObject("Visual").transform;
        visual.SetParent(go.transform, false);
        Part(PrimitiveType.Cylinder, visual, new Vector3(0f, -0.28f, 0f), new Vector3(0.34f, 0.03f, 0.34f), baseColor);
        Part(PrimitiveType.Cylinder, visual, new Vector3(0f, -0.23f, 0f), new Vector3(0.26f, 0.025f, 0.26f), color);
        Part(PrimitiveType.Cylinder, visual, new Vector3(0f, -0.08f, 0f), new Vector3(0.17f, 0.13f, 0.17f), color);
        Part(PrimitiveType.Sphere, visual, new Vector3(0f, 0.06f, 0f), new Vector3(0.25f, 0.06f, 0.25f), baseColor);
        Part(PrimitiveType.Sphere, visual, new Vector3(0f, 0.19f, 0f), Vector3.one * 0.22f, color);

        var person = go.AddComponent<Person>();
        person.visual = visual;
        people.Add(person);
    }

    void SpawnTree(Vector3 local)
    {
        bool pine = Random.value < 0.45f;
        float height = Random.Range(1.3f, 2.0f);
        var go = new GameObject(pine ? "Pine" : "Tree");
        go.transform.SetParent(rootedRoot, false);
        local.y = GroundTop;
        go.transform.localPosition = local;
        go.transform.localRotation = Quaternion.Euler(0f, Random.Range(0f, 360f), 0f);

        Color trunk = Hex("#a8774f");
        Color leaf = LeafColors[Random.Range(0, LeafColors.Length)];
        float trunkHeight = height * (pine ? 0.35f : 0.5f);
        Part(PrimitiveType.Cylinder, go.transform, new Vector3(0f, trunkHeight / 2f, 0f), new Vector3(0.16f, trunkHeight / 2f, 0.16f), trunk);

        float canopyRadius;
        if (pine)
        {
            canopyRadius = 0.48f;
            for (int i = 0; i < 3; i++)
            {
                float w = 0.95f - i * 0.22f;
                float y = trunkHeight * 0.7f + i * height * 0.2f;
                MeshPart("Leaves", go.transform, MeshFactory.Cone(), new Vector3(0f, y, 0f), new Vector3(w, height * 0.38f, w), Color.Lerp(leaf, Hex("#3f8f6a"), 0.35f));
            }
        }
        else
        {
            canopyRadius = 0.5f;
            Part(PrimitiveType.Sphere, go.transform, new Vector3(0f, trunkHeight + 0.32f, 0f), Vector3.one * 0.9f, leaf);
            Part(PrimitiveType.Sphere, go.transform, new Vector3(0.22f, trunkHeight + 0.12f, 0.1f), Vector3.one * 0.55f, Color.Lerp(leaf, Color.white, 0.12f));
            Part(PrimitiveType.Sphere, go.transform, new Vector3(-0.2f, trunkHeight + 0.18f, -0.12f), Vector3.one * 0.5f, Color.Lerp(leaf, Color.black, 0.08f));
        }

        var trunkCollider = go.AddComponent<CapsuleCollider>();
        trunkCollider.center = new Vector3(0f, trunkHeight / 2f + 0.05f, 0f);
        trunkCollider.height = trunkHeight + 0.1f;
        trunkCollider.radius = 0.09f;
        var canopyCollider = go.AddComponent<SphereCollider>();
        canopyCollider.center = new Vector3(0f, pine ? height * 0.55f : trunkHeight + 0.3f, 0f);
        canopyCollider.radius = canopyRadius;

        var uprootable = go.AddComponent<Uprootable>();
        uprootable.uprootTilt = Civilization.TreeTilt;
        uprootable.mass = 2f + height;
        trees.Add(uprootable);
    }

    void SpawnRock(Vector3 local, float size)
    {
        var go = new GameObject("Rock");
        go.layer = RockLayer;
        go.transform.SetParent(PropsRoot, false);
        go.transform.SetPositionAndRotation(WorldRoot.TransformPoint(local), Random.rotation);
        go.transform.localScale = new Vector3(size, size * Random.Range(0.6f, 0.85f), size * Random.Range(0.8f, 1.1f));

        Mesh mesh = MeshFactory.Rock(Random.Range(0, 100000));
        go.AddComponent<MeshFilter>().sharedMesh = mesh;
        var renderer = go.AddComponent<MeshRenderer>();
        renderer.sharedMaterial = Mat(RockColors[Random.Range(0, RockColors.Length)]);
        var collider = go.AddComponent<MeshCollider>();
        collider.sharedMesh = mesh;
        collider.convex = true;
        collider.sharedMaterial = rockPhysics;

        var body = go.AddComponent<Rigidbody>();
        body.mass = 6f * size * size * size + 0.6f;
        body.interpolation = RigidbodyInterpolation.Interpolate;
        body.collisionDetectionMode = CollisionDetectionMode.ContinuousSpeculative;
        body.angularDamping = 0.5f;
        rocks.Add(body);
    }

    // =====================================================================
    //  매 프레임
    // =====================================================================

    /// <summary>
    /// 기울기 0°: 밤 (어두운 남색 하늘, 희미한 달빛, 꺼진 태양, 별)
    /// 기울일수록: 태양이 켜지며 새벽빛을 지나 밝은 낮이 된다.
    /// </summary>
    // 0~50%: 밤 → 노을 → 낮으로 색이 바뀐다.
    // 50~100%: 색은 낮 그대로, 밝기만 기본 낮 밝기의 70%에서 100%까지 점점 밝아진다.
    const float FullDayAt = 0.5f;
    const float DayDimming = 0.7f;   // 50%일 때의 밝기 비율

    void ApplySun()
    {
        float level = Mathf.Clamp01(SunLevel / FullDayAt);
        float noon = Mathf.InverseLerp(FullDayAt, 1f, SunLevel);
        // 밤 밝기는 그대로 두고, 밤보다 밝은 부분만 줄인다. 0~50%에서는 70%, 그 뒤로 100%까지 부드럽게 올라간다.
        float bright = Mathf.Lerp(DayDimming, 1f, Mathf.SmoothStep(0f, 1f, noon));
        // 처음 조금만 기울여도 태양에 불이 들어오는 것이 보이도록 빠르게 올라가는 곡선
        float glowUp = Mathf.Sqrt(level);

        // 태양 구는 조금만 켜도 불이 들어온 게 보이도록 빠르게 올라가는 곡선을 쓴다.
        Color sunColor = Ramp(SunBallRamp, glowUp);
        if (sunMat != null && !SunFallen) sunMat.color = sunColor;   // 떨어진 태양은 FallingSun이 칠한다
        if (sunLight != null)
        {
            // 낮에 화면이 하얗게 날아가지 않도록 최대 밝기는 조금 눌러 둔다.
            sunLight.intensity = level * bright;
            sunLight.shadowStrength = Mathf.Lerp(0.25f, 0.7f, level);
            sunLight.color = Color.Lerp(sunColor, Color.white, 0.25f);
        }
        if (glow != null && !SunFallen)
        {
            glow.localScale = Vector3.one * (1.5f + level * 3.8f);
            Color glowColor = Ramp(SunGlowRamp, level);
            glowColor.a = glowUp * 0.42f;
            glowMat.SetColor("_TintColor", glowColor);
        }
        if (keyLight != null)
        {
            // 한낮에는 또렷한 흰 햇빛과 진한 그림자, 노을 무렵에는 낮고 따뜻한 빛
            keyLight.intensity = Mathf.Lerp(0.18f, 0.18f + (0.88f - 0.18f) * bright, Mathf.Pow(level, 0.8f));
            keyLight.color = Ramp(KeyLightRamp, level);
        }
        RenderSettings.ambientLight = Color.Lerp(AmbientRamp[0], Ramp(AmbientRamp, level), bright);

        // 하늘은 밝기를 덜 줄여서 칙칙한 회색이 되지 않게 한다.
        if (mainCamera != null) mainCamera.backgroundColor = Ramp(SkyRamp, level) * Mathf.Lerp(0.86f, 1f, (bright - DayDimming) / (1f - DayDimming));

        // 태양이 떨어지면 진짜로 불이 꺼진다: 주광·주변광을 거의 끄고 하늘은 우주처럼 깜깜하게.
        if (SunFallen)
        {
            if (sunLight != null) sunLight.enabled = false;
            if (keyLight != null) keyLight.intensity = 0.07f;
            RenderSettings.ambientLight = new Color(0.07f, 0.08f, 0.13f);
            if (mainCamera != null) mainCamera.backgroundColor = Hex("#05060f");
        }
        // 틀이 터지는 순간 번쩍인다.
        float flash = Mathf.Clamp01((flashUntil - Time.time) / flashDuration);
        if (flash > 0f && mainCamera != null)
        {
            mainCamera.backgroundColor = Color.Lerp(mainCamera.backgroundColor, flashColor, flash * flash);
            RenderSettings.ambientLight = Color.Lerp(RenderSettings.ambientLight, flashColor, flash * 0.8f);
        }

        // 태양이 50% 이상이면 하늘을 웹 페이지 배경의 하늘색 그라데이션과 똑같이 맞춘다.
        UpdateDaySky(SunFallen ? 0f : Mathf.SmoothStep(0f, 1f, Mathf.InverseLerp(DaySkyFrom, FullDayAt, SunLevel)) * (1f - flash));

        // 별은 밤에만. 태양이 15% 밝아지면 모두 사라진다.
        float night = 1f - Mathf.Clamp01(level / 0.3f);
        for (int i = 0; i < stars.Count; i++)
        {
            float twinkle = 0.75f + 0.25f * Mathf.Sin(Time.time * 2.3f + i * 1.7f);
            stars[i].localScale = Vector3.one * (starSizes[i] * night * twinkle);
        }
    }

    // ---------------------------------------------------------------------
    // 낮 하늘 = 웹 페이지 배경 (위·아래 색은 웹이 게임 화면 위치에 맞춰 보내 준다)
    // ---------------------------------------------------------------------
    const float DaySkyFrom = 0.4f;   // 40%부터 섞이기 시작해 50%에서 완전히 같아진다
    Color daySkyTop = Hex("#c0e4f6");
    Color daySkyBottom = Hex("#e7e4ec");
    MeshFilter daySkyFilter;
    MeshRenderer daySkyRenderer;
    readonly Color[] daySkyColors = new Color[4];

    /// <summary>웹에서 "#rrggbb,#rrggbb" (게임 화면 위쪽, 아래쪽 배경색)</summary>
    [Preserve] public void SetDaySky(string colors)
    {
        var parts = colors.Split(',');
        if (parts.Length != 2) return;
        if (ColorUtility.TryParseHtmlString(parts[0].Trim(), out var top)) daySkyTop = top;
        if (ColorUtility.TryParseHtmlString(parts[1].Trim(), out var bottom)) daySkyBottom = bottom;
    }

    void UpdateDaySky(float amount)
    {
        if (mainCamera == null) return;
        if (daySkyRenderer == null)
        {
            if (amount <= 0f) return;
            var shader = Shader.Find("UI/Default") ?? Shader.Find("Sprites/Default");
            if (shader == null) return;
            var go = new GameObject("DaySky");
            go.transform.SetParent(mainCamera.transform, false);
            var mesh = new Mesh { name = "DaySky" };
            mesh.vertices = new[] { new Vector3(-0.5f, -0.5f, 0f), new Vector3(0.5f, -0.5f, 0f), new Vector3(-0.5f, 0.5f, 0f), new Vector3(0.5f, 0.5f, 0f) };
            mesh.triangles = new[] { 0, 2, 1, 2, 3, 1 };
            mesh.colors = daySkyColors;
            mesh.bounds = new Bounds(Vector3.zero, Vector3.one * 100000f);
            daySkyFilter = go.AddComponent<MeshFilter>();
            daySkyFilter.sharedMesh = mesh;
            daySkyRenderer = go.AddComponent<MeshRenderer>();
            daySkyRenderer.shadowCastingMode = ShadowCastingMode.Off;
            daySkyRenderer.receiveShadows = false;
            // 무엇보다 먼저 그리고 깊이를 남기지 않는다: 하늘처럼 모든 것 뒤에 깔린다.
            daySkyRenderer.sharedMaterial = new Material(shader) { renderQueue = 1000 };
        }
        bool show = amount > 0.001f;
        daySkyRenderer.enabled = show;
        if (!show) return;

        // 카메라 앞을 꽉 채우는 크기로 둔다 (시점이 바뀌어도).
        float d = mainCamera.nearClipPlane * 4f + 1f;
        float h = 2f * d * Mathf.Tan(mainCamera.fieldOfView * 0.5f * Mathf.Deg2Rad) * 1.1f;
        var t = daySkyRenderer.transform;
        t.localPosition = new Vector3(0f, 0f, d);
        t.localRotation = Quaternion.identity;
        t.localScale = new Vector3(h * mainCamera.aspect, h, 1f);

        Color top = daySkyTop, bottom = daySkyBottom;
        top.a = bottom.a = amount;
        daySkyColors[0] = daySkyColors[1] = bottom;
        daySkyColors[2] = daySkyColors[3] = top;
        daySkyFilter.sharedMesh.colors = daySkyColors;
        if (amount >= 0.999f) mainCamera.backgroundColor = Color.Lerp(top, bottom, 0.5f);
    }

    /// <summary>SunStops 위치마다 정한 색 사이를 부드럽게 잇는다.</summary>
    static Color Ramp(Color[] colors, float t)
    {
        t = Mathf.Clamp01(t);
        for (int i = 1; i < SunStops.Length; i++)
        {
            if (t > SunStops[i]) continue;
            float k = Mathf.InverseLerp(SunStops[i - 1], SunStops[i], t);
            return Color.Lerp(colors[i - 1], colors[i], Mathf.SmoothStep(0f, 1f, k));
        }
        return colors[^1];
    }

    // =====================================================================
    //  문명 단계에서 부르는 동작
    // =====================================================================

    /// <summary>인간이 만져서 치운 나무를 목록에서 뺀다.</summary>
    public void RemoveTree(Uprootable tree) => trees.Remove(tree);

    /// <summary>바벨탑이 태양을 들이받아 태양이 떨어진다.</summary>
    public void DropSun()
    {
        if (SunFallen) return;
        SunFallen = true;
        sunHeld = 0f;
        sunRope.SetActive(false);
        sun.SetParent(PropsRoot, true);
        var body = sun.gameObject.AddComponent<Rigidbody>();
        body.mass = 2f;
        body.interpolation = RigidbodyInterpolation.Interpolate;
        body.collisionDetectionMode = CollisionDetectionMode.ContinuousSpeculative;
        Vector3 side = Vector3.ProjectOnPlane(Random.onUnitSphere, WorldUp).normalized;
        body.AddForce(side * 2.8f, ForceMode.VelocityChange);   // 탑을 비켜 땅으로 떨어지게

        // 첨탑이 태양을 들이받는 순간: 불꽃이 튀고 번쩍이며 세상이 흔들린다.
        sun.gameObject.AddComponent<FallingSun>();
        Vector3 hit = sun.position - WorldUp * 0.4f;
        Fx.Sparks(hit, 90, 7f * Mathf.Sqrt(Scale), 1.1f);
        Fx.Fireball(hit, 1.1f * Mathf.Sqrt(Scale), 0.8f);
        Flash(Color.white, 0.3f);
        Shake(0.6f);
        Report();
    }

    /// <summary>세상을 붙잡고 있던 틀과 유리가 전부 사방으로 터져 나간다.</summary>
    public void Explode()
    {
        if (Exploded) return;
        Exploded = true;
        Report();
        Vector3 center = WorldRoot.position;
        foreach (var (wall, _, _) in walls) wall.enabled = false;

        // 모서리 틀 12개: 바깥쪽으로 튕겨 나가며 빙글빙글 돈다.
        foreach (var (bar, _, _, _) in frameBars)
        {
            var piece = Instantiate(bar, bar.transform.position, bar.transform.rotation, PropsRoot);
            piece.transform.localScale = bar.transform.lossyScale;
            Vector3 outward = (bar.transform.position - center).normalized;
            Launch(piece, outward * Random.Range(8f, 13f) + Random.insideUnitSphere * 2f, Random.insideUnitSphere * 7f);
            bar.SetActive(false);
        }
        // 유리 여섯 면: 조각조각 깨져 바깥으로 흩어진다.
        foreach (var (pane, axis, sign) in panes)
        {
            Vector3 normal = Vector3.zero;
            normal[axis] = sign;
            normal = WorldRoot.TransformDirection(normal);
            for (int i = 0; i < 9; i++)
            {
                Vector3 local = Vector3.zero;
                local[axis] = sign * Half;
                local[(axis + 1) % 3] = Random.Range(-Half, Half);
                local[(axis + 2) % 3] = Random.Range(-Half, Half);
                var shard = GameObject.CreatePrimitive(PrimitiveType.Cube);
                shard.name = "Shard";
                Destroy(shard.GetComponent<Collider>());
                shard.transform.SetParent(PropsRoot, false);
                shard.transform.SetPositionAndRotation(WorldRoot.TransformPoint(local), Random.rotation);
                float k = Random.Range(0.5f, 1.3f) * Mathf.Sqrt(Scale);
                shard.transform.localScale = new Vector3(k, 0.03f, k * Random.Range(0.6f, 1f));
                var shardRenderer = shard.GetComponent<MeshRenderer>();
                shardRenderer.sharedMaterial = glassMaterial;
                shardRenderer.shadowCastingMode = ShadowCastingMode.Off;
                Launch(shard, normal * Random.Range(5f, 10f) + Random.insideUnitSphere * 2f, Random.insideUnitSphere * 9f);
            }
            pane.SetActive(false);
        }
        // 땅과 바벨탑, 땅에 박혀 있던 것들도 산산조각 난다.
        ShatterGround(center);
        ShatterBabel();

        // 네 모서리와 위쪽 꼭짓점에서 연달아 터진다.
        for (int i = 0; i < 8; i++)
        {
            Vector3 corner = new Vector3((i & 1) == 0 ? -Half : Half, (i & 2) == 0 ? -Half : Half, (i & 4) == 0 ? -Half : Half);
            Vector3 p = WorldRoot.TransformPoint(corner);
            Fx.Fireball(p, 1.3f * Mathf.Sqrt(Scale), Random.Range(0.8f, 1.3f));
            Fx.Sparks(p, 40, 8f * Mathf.Sqrt(Scale), 1.2f);
        }
        Flash(Color.white, 0.6f);
        Shake(1f);
        Report();
    }

    Flyer Launch(GameObject go, Vector3 velocity, Vector3 spin)
    {
        var flyer = go.AddComponent<Flyer>();
        flyer.velocity = velocity;
        flyer.spin = spin;
        flyer.maxDistance = FarAway;   // 화면 밖으로 멀리 나가면 지워 자원을 아낀다
        flyers.Add(go);
        return flyer;
    }

    /// <summary>
    /// 폭발 조각 하나를 날린다. 번갈아 가며 절반은 빠르게 화면 밖으로 사라지고,
    /// 절반은 조금만 밀려나 천천히 멈춘 뒤 리셋할 때까지 그 자리에 떠 있다.
    /// </summary>
    void LaunchHalf(GameObject go, Vector3 outward)
    {
        flingNext = !flingNext;
        float k = Mathf.Sqrt(Scale);
        if (outward.sqrMagnitude < 0.0001f) outward = Random.onUnitSphere;
        outward.Normalize();
        if (flingNext)
        {
            var flyer = Launch(go, (outward * Random.Range(14f, 22f) + Random.insideUnitSphere * 4f) * k, Random.insideUnitSphere * 11f);
            flyer.drag = 0.05f;
        }
        else
        {
            // 처음엔 세게 터져 나가다가 원래 상자 크기 안팎까지 퍼진 뒤 천천히 멈춘다.
            var flyer = Launch(go, (outward * Random.Range(5f, 8.5f) + Random.insideUnitSphere * 1.8f) * k, Random.insideUnitSphere * 6f);
            // 그 뒤엔 저마다 다른 속도로 천천히 흘러가다 화면 밖으로 사라진다.
            flyer.drag = 1.1f;
            flyer.spinDrag = 0.35f;
            flyer.cruise = Random.Range(0.25f, 1.6f) * k;
            flyer.life = 0f;
        }
    }

    /// <summary>땅(흙·잔디)을 격자 조각으로 쪼개 날리고, 땅에 박힌 길·건물·나무도 함께 날린다.</summary>
    void ShatterGround(Vector3 center)
    {
        groundShattered = true;
        var dirtMat = dirt.GetComponent<MeshRenderer>().sharedMaterial;
        var grassMat = grass.GetComponent<MeshRenderer>().sharedMaterial;
        float dirtTop = GroundTop - 0.22f;
        float dirtHeight = dirtTop + Half;
        float grassHeight = GroundTop - dirtTop;
        const int n = 8;
        Vector3 up = WorldUp;
        float cell = Size / n;
        for (int i = 0; i < n; i++)
        {
            for (int j = 0; j < n; j++)
            {
                float x = -Half + cell * (i + 0.5f);
                float z = -Half + cell * (j + 0.5f);
                var chunk = new GameObject("GroundChunk").transform;
                chunk.SetParent(PropsRoot, false);
                chunk.SetPositionAndRotation(WorldRoot.TransformPoint(new Vector3(x, (-Half + GroundTop) / 2f, z)), WorldRoot.rotation);
                float w = cell * Random.Range(0.86f, 0.97f);
                float h = dirtHeight * Random.Range(0.75f, 1f);
                ChunkPart(chunk, new Vector3(0f, (dirtHeight - h) / 2f - grassHeight / 2f, 0f), new Vector3(w, h * 0.45f, w), dirtMat);
                ChunkPart(chunk, new Vector3(0f, (dirtHeight + grassHeight) / 2f - grassHeight / 2f, 0f), new Vector3(w, grassHeight, w), grassMat);
                LaunchHalf(chunk.gameObject, (chunk.position - center).normalized + up * 0.8f);

                // 아래쪽 흙덩이는 따로 떨어져 나간다.
                var lower = new GameObject("GroundChunk").transform;
                lower.SetParent(PropsRoot, false);
                lower.SetPositionAndRotation(chunk.TransformPoint(new Vector3(0f, (dirtHeight - h) / 2f - grassHeight / 2f - h * 0.5f, 0f)), Random.rotation);
                ChunkPart(lower, Vector3.zero, new Vector3(w * Random.Range(0.7f, 0.95f), h * 0.5f, w * Random.Range(0.7f, 0.95f)), dirtMat);
                LaunchHalf(lower.gameObject, (lower.position - center).normalized + up * 0.3f);
            }
        }
        dirt.gameObject.SetActive(false);
        grass.gameObject.SetActive(false);
        dirtBand.gameObject.SetActive(false);
        foreach (var (t, _, _, _) in decorations) if (t) t.gameObject.SetActive(false);

        // 땅에 박혀 있던 것(길, 바닥 무늬, 심은 나무, 남은 건물). 바벨탑은 따로 쪼갠다.
        var babel = civilization.BabelRoot;
        var rooted = new List<Transform>();
        foreach (Transform child in rootedRoot) if (child != babel) rooted.Add(child);
        foreach (var t in rooted)
        {
            if (t.name == "GridLine" || t.name.StartsWith("Road"))
            {
                ShatterStrip(t, center, up);
                continue;
            }
            foreach (var body in t.GetComponentsInChildren<Rigidbody>()) body.isKinematic = true;
            foreach (var col in t.GetComponentsInChildren<Collider>()) col.enabled = false;
            t.SetParent(PropsRoot, true);
            LaunchHalf(t.gameObject, t.position - center);
        }
    }

    /// <summary>
    /// 길·네온 격자처럼 바닥에 길게 깔린 것: 길쭉한 조각은 짧게 끊어서 하나하나 날린다
    /// (통째로 날아가면 긴 막대가 떠다녀 어색하다).
    /// </summary>
    void ShatterStrip(Transform strip, Vector3 center, Vector3 up)
    {
        float seg = Mathf.Max(0.3f, Size / 14f);
        foreach (var r in strip.GetComponentsInChildren<MeshRenderer>())
        {
            Transform src = r.transform;
            Vector3 size = src.lossyScale;
            int axis = size.x >= size.y && size.x >= size.z ? 0 : size.z >= size.y ? 2 : 1;
            float length = size[axis];
            int pieces = Mathf.Clamp(Mathf.CeilToInt(length / seg), 1, 24);
            Vector3 dir = src.rotation * (axis == 0 ? Vector3.right : axis == 1 ? Vector3.up : Vector3.forward);
            for (int i = 0; i < pieces; i++)
            {
                var piece = Instantiate(r.gameObject, PropsRoot);
                piece.name = "StripPiece";
                foreach (Transform child in piece.transform) Destroy(child.gameObject);
                var col = piece.GetComponent<Collider>();
                if (col) Destroy(col);
                float offset = -length / 2f + length / pieces * (i + 0.5f);
                piece.transform.SetPositionAndRotation(src.position + dir * offset, src.rotation);
                Vector3 s = size;
                s[axis] = length / pieces * Random.Range(0.7f, 0.92f);
                piece.transform.localScale = s;
                LaunchHalf(piece, (piece.transform.position - center).normalized + up * 0.8f);
            }
        }
        Destroy(strip.gameObject);
    }

    void ChunkPart(Transform parent, Vector3 localPosition, Vector3 size, Material material)
    {
        var go = GameObject.CreatePrimitive(PrimitiveType.Cube);
        go.name = "Chunk";
        Destroy(go.GetComponent<Collider>());
        go.transform.SetParent(parent, false);
        go.transform.localPosition = localPosition;
        go.transform.localScale = size;
        go.GetComponent<MeshRenderer>().sharedMaterial = material;
    }

    /// <summary>바벨탑 층마다 돌덩이 여러 개로 쪼개 날리고, 첨탑은 통째로 날린다.</summary>
    void ShatterBabel()
    {
        var babel = civilization.BabelRoot;
        if (babel == null || !babel.gameObject.activeSelf) return;
        Vector3 axisPoint = babel.position;
        Vector3 up = babel.up;
        var spires = new List<Transform>();
        foreach (Transform tier in babel)
        {
            if (tier.name == "Spire" || tier.name == "Eerie") { spires.Add(tier); continue; }
            if (tier.name != "Tier" || tier.childCount == 0) continue;
            var body = tier.GetChild(0);
            float r = body.localScale.x / 2f;
            float h = body.localScale.y * 2f;
            var material = body.GetComponent<MeshRenderer>().sharedMaterial;
            int pieces = Mathf.Clamp(Mathf.RoundToInt(r * 7f), 5, 10);
            for (int k = 0; k < pieces * 2; k++)
            {
                // 층 하나를 위아래 두 줄, 둘레 여러 조각으로 쪼갠다.
                int row = k / pieces;
                float a = (k % pieces + Random.Range(-0.2f, 0.2f)) / pieces * Mathf.PI * 2f;
                Vector3 local = new Vector3(Mathf.Cos(a) * r * 0.6f, h * (row == 0 ? 0.25f : 0.75f), Mathf.Sin(a) * r * 0.6f);
                var rock = GameObject.CreatePrimitive(PrimitiveType.Cube);
                rock.name = "BabelChunk";
                Destroy(rock.GetComponent<Collider>());
                rock.transform.SetParent(PropsRoot, false);
                rock.transform.SetPositionAndRotation(
                    tier.TransformPoint(local),
                    babel.rotation * Quaternion.Euler(Random.Range(-12f, 12f), -a * Mathf.Rad2Deg, Random.Range(-12f, 12f)));
                float s = Random.Range(0.8f, 1.1f);
                rock.transform.localScale = new Vector3(r * 0.55f * s, h * 0.48f, r * 0.5f * s);
                rock.GetComponent<MeshRenderer>().sharedMaterial = material;
                Vector3 outward = rock.transform.position - (axisPoint + up * Vector3.Dot(rock.transform.position - axisPoint, up));
                LaunchHalf(rock, outward.normalized + up * Random.Range(0.2f, 0.7f));
            }
        }
        foreach (var spire in spires)
        {
            spire.SetParent(PropsRoot, true);
            LaunchHalf(spire.gameObject, up);
        }
        babel.gameObject.SetActive(false);
    }

    /// <summary>무중력이 되어 모두 우주로 떠오른다.</summary>
    public void BeginEscape()
    {
        Escaping = true;
        ZeroG = true;
        Physics.gravity = Vector3.zero;
        foreach (var person in people) if (person) person.Nudge();
        orbitZoom = Mathf.Max(orbitZoom, 1.5f);   // 멀리서 보이도록 카메라를 뒤로
        cameraInputTime = -10f;
        Report();
    }

    void RestoreSunAndFrame()
    {
        foreach (var flyer in flyers) if (flyer) Destroy(flyer);
        flyers.Clear();
        if (SunFallen)
        {
            var body = sun.GetComponent<Rigidbody>();
            if (body) DestroyImmediate(body);
            var falling = sun.GetComponent<FallingSun>();
            if (falling) Destroy(falling);
            sun.SetParent(WorldRoot, false);
            sun.localPosition = SunHome;
            sun.localRotation = Quaternion.identity;
            sunRope.SetActive(true);
            sunLight.enabled = true;
        }
        foreach (var (wall, _, _) in walls) wall.enabled = true;
        foreach (var (pane, _, _) in panes) pane.SetActive(true);
        foreach (var (bar, _, _, _) in frameBars) bar.SetActive(true);
        if (groundShattered)
        {
            dirt.gameObject.SetActive(true);
            grass.gameObject.SetActive(true);
            dirtBand.gameObject.SetActive(true);
            foreach (var (t, _, _, _) in decorations) if (t) t.gameObject.SetActive(true);
            groundShattered = false;
        }
        SunFallen = false;
        Exploded = false;
        Escaping = false;
        hoverCruise.Clear();
    }

    /// <summary>혹시라도 큐브 밖으로 빠져나간 물체는 안으로 되돌린다.</summary>
    void ContainEscapees()
    {
        float limit = Half + 0.2f;
        foreach (var person in people) if (person) Contain(person.transform, person.GetComponent<Rigidbody>(), limit);
        foreach (var rock in rocks) if (rock) Contain(rock.transform, rock, limit);
        foreach (var tree in trees) if (tree && !tree.Rooted) Contain(tree.transform, tree.GetComponent<Rigidbody>(), limit + 0.5f);
    }

    void Contain(Transform t, Rigidbody body, float limit)
    {
        Vector3 local = WorldRoot.InverseTransformPoint(t.position);
        if (Mathf.Abs(local.x) < limit && Mathf.Abs(local.y) < limit && Mathf.Abs(local.z) < limit) return;
        Vector3 safe = new Vector3(Mathf.Clamp(local.x, -2f, 2f), 0.5f, Mathf.Clamp(local.z, -2f, 2f));
        t.position = WorldRoot.TransformPoint(safe);
        if (body != null)
        {
            body.position = t.position;
            body.linearVelocity = Vector3.zero;
            body.angularVelocity = Vector3.zero;
        }
    }

    public void Report()
    {
        int fallen = 0;
        foreach (var person in people) if (person && person.IsFallen) fallen++;
        int uprooted = 0;
        foreach (var tree in trees) if (tree && !tree.Rooted) uprooted++;
        float chaos = people.Count == 0 ? 0f : (float)fallen / people.Count;
        civilization.Count(out int standing, out int total, out int debris);
        string json = string.Format(
            CultureInfo.InvariantCulture,
            "{{\"people\":{0},\"fallen\":{1},\"trees\":{2},\"uprooted\":{3},\"rocks\":{4},\"tilt\":{5:0.0},\"sun\":{6:0.000},\"chaos\":{7:0.00},\"zeroG\":{8},\"camera\":{9},\"quaking\":{10},"
            + "\"era\":{11},\"standing\":{12},\"total\":{13},\"minTilt\":{14:0},\"sunFallen\":{15},\"escaping\":{16},"
            + "\"debris\":{17},\"entered\":{18},\"scale\":{19:0.00},\"bloomed\":{20},\"exploded\":{21}}}",
            people.Count, fallen, trees.Count, uprooted, rocks.Count, TiltAngle, SunLevel, chaos,
            ZeroG ? "true" : "false", cameraMode, Quaking ? "true" : "false",
            (int)civilization.Current, standing, total, civilization.CurrentMinTilt,
            SunFallen ? "true" : "false", Escaping ? "true" : "false",
            debris, civilization.Entered, targetScale, Bloomed ? "true" : "false", Exploded ? "true" : "false");
        WebBridge.Report(json);
    }

    // =====================================================================
    //  도우미
    // =====================================================================

    public Vector3 RandomGroundPoint(float radius, List<Vector4> occupied = null)
    {
        float r = Half - 0.6f;
        Vector3 candidate = Vector3.zero;
        for (int attempt = 0; attempt < 40; attempt++)
        {
            candidate = new Vector3(Random.Range(-r, r), GroundTop, Random.Range(-r, r));
            if (occupied == null) break;
            bool free = true;
            foreach (var o in occupied)
            {
                float minDistance = o.w + radius;
                if ((new Vector2(o.x, o.z) - new Vector2(candidate.x, candidate.z)).sqrMagnitude < minDistance * minDistance) { free = false; break; }
            }
            if (free) break;
        }
        occupied?.Add(new Vector4(candidate.x, candidate.y, candidate.z, radius));
        return candidate;
    }

    public Material Mat(Color color)
    {
        if (materials.TryGetValue(color, out var material)) return material;
        material = new Material(opaqueMaterial) { color = color };
        materials[color] = material;
        return material;
    }

    public GameObject Part(PrimitiveType type, Transform parent, Vector3 localPosition, Vector3 scale, Color color)
    {
        var go = GameObject.CreatePrimitive(type);
        Destroy(go.GetComponent<Collider>());
        go.transform.SetParent(parent, false);
        go.transform.localPosition = localPosition;
        go.transform.localScale = scale;
        go.GetComponent<MeshRenderer>().sharedMaterial = Mat(color);
        return go;
    }

    public GameObject MeshPart(string name, Transform parent, Mesh mesh, Vector3 localPosition, Vector3 scale, Color color)
    {
        var go = new GameObject(name);
        go.transform.SetParent(parent, false);
        go.transform.localPosition = localPosition;
        go.transform.localScale = scale;
        go.AddComponent<MeshFilter>().sharedMesh = mesh;
        go.AddComponent<MeshRenderer>().sharedMaterial = Mat(color);
        return go;
    }

    GameObject Box(string name, Transform parent, Vector3 localPosition, Vector3 size, Color color, bool collide)
    {
        var go = GameObject.CreatePrimitive(PrimitiveType.Cube);
        go.name = name;
        if (!collide) Destroy(go.GetComponent<Collider>());
        go.transform.SetParent(parent, false);
        go.transform.localPosition = localPosition;
        go.transform.localScale = size;
        go.GetComponent<MeshRenderer>().sharedMaterial = Mat(color);
        return go;
    }

    /// <summary>빛을 받지 않고 스스로 빛나 보이는 재질 (네온, 티끌)</summary>
    public Material Unlit(Color color)
    {
        if (unlitMaterials.TryGetValue(color, out var material)) return material;
        material = new Material(sunMaterial) { color = color };
        unlitMaterials[color] = material;
        return material;
    }

    /// <summary>네온처럼 빛나는 상자 조각</summary>
    public GameObject Neon(Transform parent, Vector3 localPosition, Vector3 scale, Color color)
    {
        var go = Part(PrimitiveType.Cube, parent, localPosition, scale, color);
        var r = go.GetComponent<MeshRenderer>();
        r.sharedMaterial = Unlit(color);
        r.shadowCastingMode = ShadowCastingMode.Off;
        return go;
    }

    public static Color Hex(string hex) => ColorUtility.TryParseHtmlString(hex, out var c) ? c : Color.magenta;
}
