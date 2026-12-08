using System.Collections;
using System.Collections.Generic;
using UnityEngine;

/// <summary>
/// 인류의 진화.
/// 나무가 모두 뽑히면 → 나무집(15°) → 중세 건물(30°) → 아파트(45°) → 사이버펑크 빌딩(60°)
/// 무너진 나무·건물은 일어선 인간이 걸어가 손을 대야 치워진다. 모두 무너지고 모두 치워지면
/// 세상이 15% 커지고, 더 튼튼한 다음 시대 건물이 지어진다.
/// 사이버펑크 빌딩마저 무너지면 바벨탑을 쌓고, 모든 인간이 탑에 들어가면 태양을 떨어뜨린다.
/// 그 뒤 세상을 붙잡던 틀이 전부 터져 나가고 모두 무중력 우주로 탈출한다.
/// 괄호 안 각도는 그 시대 건물을 무너뜨리는 데 필요한 최소 기울기.
/// </summary>
public class Civilization : MonoBehaviour
{
    public enum Era { Trees = 0, Wood = 1, Medieval = 2, Apartment = 3, Cyber = 4, Babel = 5, Escape = 6 }

    static readonly float[] MinTilt = { 0f, 15f, 30f, 45f, 60f };
    static readonly int[] Counts = { 0, 6, 5, 4, 3 };
    static readonly float[] Footprint = { 0f, 0.65f, 0.85f, 0.75f, 0.8f };

    public Era Current { get; private set; } = Era.Trees;
    public float CurrentMinTilt => (int)Current < MinTilt.Length ? MinTilt[(int)Current] : 0f;

    readonly List<Uprootable> buildings = new();
    readonly List<GameObject> babelParts = new();
    readonly List<Person> entered = new();
    CubeWorld world;
    float doneTime;
    bool advancing;
    int collected;          // 이번 시대에 인간이 치운 잔해 수
    bool towerOpen;         // 바벨탑 문이 열려 인간들이 들어가는 중
    Transform babelRoot;
    Vector3 doorLocal;
    float towerTopLocal;
    float towerRadius = 1.6f;
    const float TouchReach = 0.45f;
    const float DoorReach = 0.6f;

    public int Entered => entered.Count;

    void Awake() => world = GetComponent<CubeWorld>();

    IReadOnlyList<Uprootable> Items => Current == Era.Trees ? world.Trees : buildings;

    /// <summary>지금 시대에 서 있는 것 / 전체 / 아직 안 치운 잔해 (나무 시대에는 나무)</summary>
    public void Count(out int standing, out int total, out int debris)
    {
        standing = 0;
        debris = 0;
        total = collected;
        if (Current >= Era.Babel) return;
        foreach (var item in Items)
        {
            if (!item) continue;
            total++;
            if (item.Rooted) standing++;
            else debris++;
        }
    }

    void Update()
    {
        if (advancing || Current >= Era.Babel) return;

        Count(out int standing, out int total, out int debris);

        // 인간이 한 명도 없으면 잔해를 치울 수 없으니 저절로 치운다.
        if (debris > 0 && ActivePeople() == 0)
            foreach (var item in new List<Uprootable>(Items))
                if (item && !item.Rooted) Collect(item);

        if (total == 0 || standing > 0 || debris > 0)
        {
            doneTime = 0f;
            return;
        }
        // 다 무너지고 다 치웠다 → 잠시 뒤 다음 시대
        doneTime += Time.deltaTime;
        if (doneTime > 0.8f) StartCoroutine(Advance());
    }

    IEnumerator Advance()
    {
        advancing = true;
        doneTime = 0f;
        buildings.Clear();
        collected = 0;

        Current++;
        // 세상이 15% 커진다 (물체 크기는 그대로). 다 커질 때까지 기다렸다가 짓는다.
        world.GrowTo(Mathf.Pow(1.15f, (int)Current));
        world.Report();
        while (world.Growing) yield return null;
        yield return new WaitForSeconds(0.3f);

        if (Current == Era.Babel) yield return BuildBabel();
        else BuildEra(Current);
        world.Report();
        advancing = false;
    }

    int ActivePeople()
    {
        int n = 0;
        foreach (var p in world.People) if (p && p.gameObject.activeSelf) n++;
        return n;
    }

    // =====================================================================
    //  인간이 향할 곳: 잔해 또는 바벨탑 문
    // =====================================================================

    /// <summary>걷고 있는 인간이 지금 가야 할 곳. 없으면 false (그냥 산책).</summary>
    public bool TryGetGoal(Vector3 from, out Vector3 goal)
    {
        goal = default;
        if (towerOpen && babelRoot != null)
        {
            goal = babelRoot.TransformPoint(WaypointToDoor(babelRoot.InverseTransformPoint(from)));
            return true;
        }
        if (Current >= Era.Babel || advancing) return false;
        float best = float.MaxValue;
        foreach (var item in Items)
        {
            if (!item || item.Rooted) continue;
            Vector3 p = ClosestPoint(item, from);
            float d = (p - from).sqrMagnitude;
            if (d < best)
            {
                best = d;
                goal = p;
            }
        }
        return best < float.MaxValue;
    }

    /// <summary>목표에 닿았으면 잔해를 치우거나 탑에 들어간다. 탑에 들어가면 true.</summary>
    public bool TryReach(Person person, Vector3 from)
    {
        Vector3 up = world.WorldUp;
        if (towerOpen && babelRoot != null)
        {
            Vector3 door = babelRoot.TransformPoint(doorLocal);
            if (Vector3.ProjectOnPlane(door - from, up).magnitude < DoorReach)
            {
                entered.Add(person);
                person.gameObject.SetActive(false);
                world.Report();
                return true;
            }
            return false;
        }
        if (Current >= Era.Babel || advancing) return false;
        foreach (var item in Items)
        {
            if (!item || item.Rooted) continue;
            if (Vector3.ProjectOnPlane(ClosestPoint(item, from) - from, up).magnitude < TouchReach)
            {
                Collect(item);
                return false;
            }
        }
        return false;
    }

    /// <summary>
    /// 탑 뒤쪽에 있는 인간은 곧장 가면 벽에 막히므로, 탑을 빙 돌아 문 쪽으로 가는 중간 지점을 준다.
    /// (탑 기준 좌표, 문은 -Z 방향)
    /// </summary>
    Vector3 WaypointToDoor(Vector3 local)
    {
        Vector2 flat = new Vector2(local.x, local.z);
        float doorAngle = -90f;
        float myAngle = Mathf.Atan2(flat.y, flat.x) * Mathf.Rad2Deg;
        float diff = Mathf.DeltaAngle(myAngle, doorAngle);
        if (Mathf.Abs(diff) < 35f || flat.magnitude < 0.1f) return doorLocal;
        // 문 쪽으로 50°씩 돌아가며 탑에서 조금 떨어진 원 위를 걷는다.
        float next = (myAngle + Mathf.Sign(diff) * Mathf.Min(50f, Mathf.Abs(diff))) * Mathf.Deg2Rad;
        float ring = towerRadius + 0.7f;
        return new Vector3(Mathf.Cos(next) * ring, doorLocal.y, Mathf.Sin(next) * ring);
    }

    static Vector3 ClosestPoint(Uprootable item, Vector3 from)
    {
        Vector3 best = item.transform.position;
        float bestDistance = float.MaxValue;
        foreach (var c in item.GetComponents<Collider>())
        {
            if (!c.enabled) continue;
            Vector3 p = c.ClosestPoint(from);
            float d = (p - from).sqrMagnitude;
            if (d < bestDistance)
            {
                bestDistance = d;
                best = p;
            }
        }
        return best;
    }

    /// <summary>인간이 손댄 잔해: 다음 건물 재료로 가져간다 (작아지며 사라짐).</summary>
    void Collect(Uprootable item)
    {
        if (Current == Era.Trees) world.RemoveTree(item);
        else buildings.Remove(item);
        foreach (var c in item.GetComponents<Collider>()) c.enabled = false;
        item.gameObject.AddComponent<PopOut>();
        collected++;
        world.Report();
    }

    void BuildEra(Era era)
    {
        int index = (int)era;
        var occupied = new List<Vector4>();
        for (int i = 0; i < Counts[index]; i++)
        {
            Vector3 local = world.RandomGroundPoint(Footprint[index], occupied);
            local.y = CubeWorld.GroundTop;
            GameObject go = era switch
            {
                Era.Wood => WoodHouse(),
                Era.Medieval => MedievalHouse(),
                Era.Apartment => Apartment(),
                _ => CyberTower(),
            };
            go.transform.SetParent(world.RootedRoot, false);
            go.transform.localPosition = local;
            go.transform.localRotation = Quaternion.Euler(0f, Random.Range(0, 4) * 90f + Random.Range(-12f, 12f), 0f);

            var uprootable = go.AddComponent<Uprootable>();
            uprootable.minTilt = MinTilt[index];
            uprootable.mass = 3f + index * 2f;
            buildings.Add(uprootable);

            go.AddComponent<PopIn>().delay = i * 0.3f + Random.Range(0f, 0.15f);
        }
    }

    // =====================================================================
    //  바벨탑 → 태양 추락 → 천장 붕괴 → 무중력 탈출
    // =====================================================================

    IEnumerator BuildBabel()
    {
        babelRoot = new GameObject("Babel").transform;
        babelRoot.SetParent(world.RootedRoot, false);
        babelRoot.localPosition = new Vector3(0f, CubeWorld.GroundTop, 0f);
        babelParts.Add(babelRoot.gameObject);

        // 태양 바로 아래까지 닿도록 커진 세상 높이에 맞춰 층 수를 정한다.
        float sunBottom = CubeWorld.Half - 0.75f - 0.4f;
        float height = sunBottom - CubeWorld.GroundTop - 0.35f;
        int tiers = Mathf.Max(5, Mathf.FloorToInt(height / 0.72f));
        float tierHeight = height / tiers;
        const float baseRadius = 1.6f;
        towerRadius = baseRadius;
        Color[] stone = { CubeWorld.Hex("#e3c48f"), CubeWorld.Hex("#d4b07a") };
        Color ledge = CubeWorld.Hex("#b48c5c");
        Color window = CubeWorld.Hex("#5a4632");
        float last = 0f;

        for (int i = 0; i < tiers; i++)
        {
            float r = Mathf.Lerp(baseRadius, 0.45f, i / (float)(tiers - 1));
            var tier = new GameObject("Tier").transform;
            tier.SetParent(babelRoot, false);
            tier.localPosition = new Vector3(0f, i * tierHeight, 0f);
            world.Part(PrimitiveType.Cylinder, tier, new Vector3(0f, tierHeight / 2f, 0f), new Vector3(r * 2f, tierHeight / 2f, r * 2f), stone[i % 2]);
            world.Part(PrimitiveType.Cylinder, tier, new Vector3(0f, tierHeight - 0.02f, 0f), new Vector3(r * 2f + 0.14f, 0.03f, r * 2f + 0.14f), ledge);
            int windows = Mathf.Max(4, Mathf.RoundToInt(r * 6f));
            for (int w = 0; w < windows; w++)
            {
                float a = (w + (i % 2) * 0.5f) / windows * Mathf.PI * 2f;
                if (i == 0 && Mathf.Abs(Mathf.DeltaAngle(a * Mathf.Rad2Deg, 270f)) < 25f) continue; // 문 자리
                var win = world.Part(PrimitiveType.Cube, tier, new Vector3(Mathf.Cos(a) * r, tierHeight * 0.45f, Mathf.Sin(a) * r), new Vector3(0.05f, 0.24f, 0.13f), window);
                win.transform.localRotation = Quaternion.Euler(0f, -a * Mathf.Rad2Deg, 0f);
            }
            if (i == 0)
            {
                // 인간들이 들어가는 큰 문 (앞쪽 -Z)
                world.Part(PrimitiveType.Cube, tier, new Vector3(0f, 0.3f, -r + 0.02f), new Vector3(0.5f, 0.6f, 0.08f), CubeWorld.Hex("#2a1f16"));
                world.Part(PrimitiveType.Cylinder, tier, new Vector3(0f, 0.6f, -r + 0.02f), new Vector3(0.5f, 0.04f, 0.5f), CubeWorld.Hex("#2a1f16"));
                doorLocal = new Vector3(0f, 0.3f, -r);
            }
            var box = tier.gameObject.AddComponent<BoxCollider>();
            box.center = new Vector3(0f, tierHeight / 2f, 0f);
            box.size = new Vector3(r * 1.45f, tierHeight, r * 1.45f);

            var pop = tier.gameObject.AddComponent<PopIn>();
            pop.delay = i * 0.4f;
            pop.speckTime = i == 0 ? 0.6f : 0.12f;
            last = pop.delay + pop.speckTime + pop.growTime;
        }
        towerTopLocal = tiers * tierHeight;

        // 탑이 다 쌓이면 문이 열리고, 모든 인간이 들어갈 때까지 기다린다.
        yield return new WaitForSeconds(last + 0.2f);
        towerOpen = true;
        world.Report();
        while (ActivePeople() > 0) yield return null;
        towerOpen = false;
        yield return new WaitForSeconds(0.8f);

        // 모두 들어갔다 → 꼭대기 첨탑이 솟아 태양을 들이받는다.
        var spire = new GameObject("Spire").transform;
        spire.SetParent(babelRoot, false);
        spire.localPosition = new Vector3(0f, towerTopLocal, 0f);
        world.MeshPart("SpireCone", spire, MeshFactory.Cone(), Vector3.zero, new Vector3(0.6f, 0.9f, 0.6f), CubeWorld.Hex("#c99a5b"));
        var spirePop = spire.gameObject.AddComponent<PopIn>();
        spirePop.speckTime = 0.15f;
        yield return new WaitForSeconds(spirePop.speckTime + spirePop.growTime * 0.6f);
        world.DropSun();

        // 세상을 붙잡던 틀이 전부 터져 나간다.
        yield return new WaitForSeconds(2.2f);
        world.Explode();
        yield return new WaitForSeconds(0.5f);

        // 탑 꼭대기에서 인간들이 무중력 우주로 쏟아져 나온다.
        world.BeginEscape();
        Vector3 top = babelRoot.TransformPoint(new Vector3(0f, towerTopLocal + 0.6f, 0f));
        foreach (var person in entered)
        {
            if (!person) continue;
            person.transform.position = top + Random.insideUnitSphere * 0.5f;
            person.gameObject.SetActive(true);
            person.Nudge();
            person.GetComponent<Rigidbody>().linearVelocity = (Random.onUnitSphere + world.WorldUp) * 0.8f;
        }
        entered.Clear();
        Current = Era.Escape;
        world.Report();
    }

    public bool TowerOpen => towerOpen;

    /// <summary>세계 리셋: 처음(나무 시대)으로 되돌린다.</summary>
    public void ResetEra()
    {
        StopAllCoroutines();
        advancing = false;
        doneTime = 0f;
        collected = 0;
        towerOpen = false;
        babelRoot = null;
        // 탑 안에 있던 인간은 리셋에서 지워지도록 다시 꺼내 둔다.
        foreach (var person in entered) if (person) person.gameObject.SetActive(true);
        entered.Clear();
        foreach (var b in buildings) if (b) Destroy(b.gameObject);
        foreach (var part in babelParts) if (part) Destroy(part);
        buildings.Clear();
        babelParts.Clear();
        Current = Era.Trees;
    }

    // =====================================================================
    //  건물 모델 (기준점은 바닥 가운데, 앞쪽은 -Z)
    // =====================================================================

    GameObject WoodHouse()
    {
        var go = new GameObject("WoodHouse");
        var t = go.transform;
        Color wall = CubeWorld.Hex("#bf8a55");
        Color plank = CubeWorld.Hex("#a87443");
        world.Part(PrimitiveType.Cube, t, new Vector3(0f, 0.3f, 0f), new Vector3(0.9f, 0.6f, 0.75f), wall);
        // 통나무 결
        for (int i = 0; i < 3; i++)
            world.Part(PrimitiveType.Cube, t, new Vector3(0f, 0.12f + i * 0.17f, 0f), new Vector3(0.92f, 0.03f, 0.77f), plank);
        world.MeshPart("Roof", t, MeshFactory.Prism(), new Vector3(0f, 0.6f, 0f), new Vector3(1.08f, 0.46f, 0.92f), CubeWorld.Hex("#7c4a2b"));
        world.Part(PrimitiveType.Cube, t, new Vector3(-0.12f, 0.17f, -0.38f), new Vector3(0.2f, 0.34f, 0.02f), CubeWorld.Hex("#5a341c"));
        world.Part(PrimitiveType.Cube, t, new Vector3(0.24f, 0.36f, -0.38f), new Vector3(0.17f, 0.15f, 0.02f), CubeWorld.Hex("#f6e7b0"));
        world.Part(PrimitiveType.Cube, t, new Vector3(0.3f, 0.95f, 0.15f), new Vector3(0.1f, 0.25f, 0.1f), CubeWorld.Hex("#8a5a3a")); // 굴뚝
        var box = go.AddComponent<BoxCollider>();
        box.center = new Vector3(0f, 0.45f, 0f);
        box.size = new Vector3(0.95f, 0.9f, 0.8f);
        return go;
    }

    GameObject MedievalHouse()
    {
        var go = new GameObject("MedievalHouse");
        var t = go.transform;
        Color stone = CubeWorld.Hex("#d9d0bd");
        Color beam = CubeWorld.Hex("#6b4a2e");
        world.Part(PrimitiveType.Cube, t, new Vector3(-0.1f, 0.4f, 0f), new Vector3(1f, 0.8f, 0.8f), stone);
        // 목조 골조 무늬
        world.Part(PrimitiveType.Cube, t, new Vector3(-0.1f, 0.42f, -0.41f), new Vector3(1.02f, 0.05f, 0.02f), beam);
        foreach (float x in new[] { -0.55f, -0.1f, 0.35f })
            world.Part(PrimitiveType.Cube, t, new Vector3(x, 0.6f, -0.41f), new Vector3(0.05f, 0.4f, 0.02f), beam);
        world.MeshPart("Roof", t, MeshFactory.Prism(), new Vector3(-0.1f, 0.8f, 0f), new Vector3(1.12f, 0.55f, 0.92f), CubeWorld.Hex("#b5523b"));
        world.Part(PrimitiveType.Cube, t, new Vector3(-0.3f, 0.2f, -0.41f), new Vector3(0.22f, 0.4f, 0.02f), beam);
        world.Part(PrimitiveType.Cube, t, new Vector3(0.1f, 0.25f, -0.41f), new Vector3(0.14f, 0.16f, 0.02f), CubeWorld.Hex("#3a3a48"));
        // 둥근 망루 + 원뿔 지붕 + 깃발
        world.Part(PrimitiveType.Cylinder, t, new Vector3(0.5f, 0.75f, 0.28f), new Vector3(0.46f, 0.75f, 0.46f), CubeWorld.Hex("#cbc1ab"));
        world.MeshPart("TowerRoof", t, MeshFactory.Cone(), new Vector3(0.5f, 1.5f, 0.28f), new Vector3(0.6f, 0.55f, 0.6f), CubeWorld.Hex("#9e3f2e"));
        world.Part(PrimitiveType.Cube, t, new Vector3(0.5f, 2.15f, 0.28f), new Vector3(0.025f, 0.25f, 0.025f), beam);
        world.Part(PrimitiveType.Cube, t, new Vector3(0.58f, 2.22f, 0.28f), new Vector3(0.16f, 0.1f, 0.01f), CubeWorld.Hex("#ffc94d"));
        world.Part(PrimitiveType.Cube, t, new Vector3(0.5f, 0.95f, 0.04f), new Vector3(0.08f, 0.14f, 0.02f), CubeWorld.Hex("#3a3a48"));
        var hall = go.AddComponent<BoxCollider>();
        hall.center = new Vector3(-0.1f, 0.55f, 0f);
        hall.size = new Vector3(1f, 1.1f, 0.85f);
        var tower = go.AddComponent<CapsuleCollider>();
        tower.center = new Vector3(0.5f, 0.9f, 0.28f);
        tower.radius = 0.24f;
        tower.height = 1.8f;
        return go;
    }

    GameObject Apartment()
    {
        var go = new GameObject("Apartment");
        var t = go.transform;
        const float w = 0.95f, h = 2.5f, d = 0.85f;
        world.Part(PrimitiveType.Cube, t, new Vector3(0f, h / 2f, 0f), new Vector3(w, h, d), CubeWorld.Hex("#ece6da"));
        world.Part(PrimitiveType.Cube, t, new Vector3(0f, h + 0.04f, 0f), new Vector3(w + 0.06f, 0.08f, d + 0.06f), CubeWorld.Hex("#c9c1b1"));
        world.Part(PrimitiveType.Cylinder, t, new Vector3(0.22f, h + 0.2f, 0.15f), new Vector3(0.24f, 0.13f, 0.24f), CubeWorld.Hex("#9fb3c4")); // 물탱크
        Color glass = CubeWorld.Hex("#7aa6cf");
        Color balcony = CubeWorld.Hex("#d6cfc2");
        for (int floor = 0; floor < 6; floor++)
        {
            float y = 0.45f + floor * 0.34f;
            for (int i = 0; i < 3; i++)
            {
                float x = -0.3f + i * 0.3f;
                world.Part(PrimitiveType.Cube, t, new Vector3(x, y, -d / 2f - 0.005f), new Vector3(0.2f, 0.17f, 0.02f), glass);
                world.Part(PrimitiveType.Cube, t, new Vector3(x, y, d / 2f + 0.005f), new Vector3(0.2f, 0.17f, 0.02f), glass);
            }
            world.Part(PrimitiveType.Cube, t, new Vector3(0f, y - 0.11f, -d / 2f - 0.04f), new Vector3(w * 0.9f, 0.03f, 0.08f), balcony);
            for (int i = 0; i < 2; i++)
            {
                float z = -0.18f + i * 0.36f;
                world.Part(PrimitiveType.Cube, t, new Vector3(-w / 2f - 0.005f, y, z), new Vector3(0.02f, 0.17f, 0.2f), glass);
                world.Part(PrimitiveType.Cube, t, new Vector3(w / 2f + 0.005f, y, z), new Vector3(0.02f, 0.17f, 0.2f), glass);
            }
        }
        world.Part(PrimitiveType.Cube, t, new Vector3(0f, 0.15f, -d / 2f - 0.01f), new Vector3(0.3f, 0.3f, 0.02f), CubeWorld.Hex("#6c7c8c"));
        var box = go.AddComponent<BoxCollider>();
        box.center = new Vector3(0f, h / 2f, 0f);
        box.size = new Vector3(w, h, d);
        return go;
    }

    GameObject CyberTower()
    {
        var go = new GameObject("CyberTower");
        var t = go.transform;
        Color cyan = CubeWorld.Hex("#3ff2ff");
        Color magenta = CubeWorld.Hex("#ff4fd8");
        Color lit = CubeWorld.Hex("#ffd76a");
        (float w, float h, Color c)[] tiers =
        {
            (1.0f, 1.4f, CubeWorld.Hex("#2b2e42")),
            (0.8f, 1.2f, CubeWorld.Hex("#34384f")),
            (0.55f, 0.7f, CubeWorld.Hex("#3d4260")),
        };
        float y = 0f;
        for (int i = 0; i < tiers.Length; i++)
        {
            var (w, h, c) = tiers[i];
            world.Part(PrimitiveType.Cube, t, new Vector3(0f, y + h / 2f, 0f), new Vector3(w, h, w), c);
            Color neon = i % 2 == 0 ? cyan : magenta;
            // 층 윗단을 두르는 네온 띠 (빛나는 재질이라 밤에도 보인다)
            NeonRing(t, y + h - 0.04f, w, neon);
            NeonRing(t, y + 0.06f, w, i % 2 == 0 ? magenta : cyan);
            // 모서리 네온 기둥
            foreach (var (sx, sz) in new[] { (-1, -1), (1, -1), (-1, 1), (1, 1) })
                world.Neon(t, new Vector3(sx * w / 2f, y + h / 2f, sz * w / 2f), new Vector3(0.035f, h * 0.9f, 0.035f), neon);
            // 창문: 몇 개만 불이 켜져 있다.
            int rows = Mathf.FloorToInt(h / 0.22f) - 1;
            for (int r = 0; r < rows; r++)
                for (int col = 0; col < 3; col++)
                {
                    if (Random.value > 0.45f) continue;
                    float x = (col - 1) * w * 0.28f;
                    float wy = y + 0.25f + r * 0.22f;
                    Color wc = Random.value < 0.6f ? lit : cyan;
                    world.Neon(t, new Vector3(x, wy, -w / 2f - 0.006f), new Vector3(w * 0.16f, 0.08f, 0.01f), wc);
                    world.Neon(t, new Vector3(-x, wy, w / 2f + 0.006f), new Vector3(w * 0.16f, 0.08f, 0.01f), wc);
                }
            y += h;
        }
        // 홀로그램 간판과 안테나
        world.Neon(t, new Vector3(0f, 2.05f, -0.42f), new Vector3(0.5f, 0.24f, 0.02f), magenta);
        world.Part(PrimitiveType.Cylinder, t, new Vector3(0f, y + 0.3f, 0f), new Vector3(0.04f, 0.3f, 0.04f), CubeWorld.Hex("#9aa0b8"));
        world.Neon(t, new Vector3(0f, y + 0.62f, 0f), Vector3.one * 0.08f, CubeWorld.Hex("#ff3b3b"));
        var box = go.AddComponent<BoxCollider>();
        box.center = new Vector3(0f, y / 2f, 0f);
        box.size = new Vector3(1f, y, 1f);
        return go;
    }

    void NeonRing(Transform t, float y, float w, Color color)
    {
        const float s = 0.035f;
        world.Neon(t, new Vector3(0f, y, -w / 2f - 0.01f), new Vector3(w + 0.02f, s, s), color);
        world.Neon(t, new Vector3(0f, y, w / 2f + 0.01f), new Vector3(w + 0.02f, s, s), color);
        world.Neon(t, new Vector3(-w / 2f - 0.01f, y, 0f), new Vector3(s, s, w + 0.02f), color);
        world.Neon(t, new Vector3(w / 2f + 0.01f, y, 0f), new Vector3(s, s, w + 0.02f), color);
    }
}
