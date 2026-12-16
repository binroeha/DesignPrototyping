using System.Collections;
using System.Collections.Generic;
using UnityEngine;

/// <summary>
/// 인류의 진화.
/// 나무(10°) → 나무집(20°) → 중세 건물(30°) → 아파트(40°) → 사이버펑크 빌딩(50°): 그 각도에 닿는 즉시 무너진다
/// 무너진 나무·건물은 일어선 인간이 걸어가 손을 대야 치워진다. 모두 무너지고 모두 치워지면
/// 세상이 15% 커지고, 더 튼튼한 다음 시대 건물이 지어진다.
/// 사이버펑크 빌딩마저 무너지면 바벨탑을 쌓고, 모든 인간이 탑에 들어가면 태양을 떨어뜨린다.
/// 그 뒤 세상을 붙잡던 틀이 전부 터져 나가고 모두 무중력 우주로 탈출한다.
/// 괄호 안 각도는 그 시대 건물을 무너뜨리는 데 필요한 최소 기울기.
/// 시대마다 처음 나무 수만큼 건물을 짓고, 건물 사이에 길을 낸다 (흙길 → 돌길 → 아스팔트).
/// 나중에 심은 나무가 뽑히면 인간이 치우고 그 자리에 지금 시대의 건물을 하나 더 짓는다.
/// </summary>
public class Civilization : MonoBehaviour
{
    public enum Era { Trees = 0, Wood = 1, Medieval = 2, Apartment = 3, Cyber = 4, Babel = 5, Escape = 6 }

    static readonly float[] MinTilt = { TreeTilt, 20f, 30f, 40f, 50f };
    public const float TreeTilt = 10f;
    static readonly float[] Footprint = { 0f, 0.65f, 0.85f, 0.75f, 0.8f };

    public Era Current { get; private set; } = Era.Trees;
    public float CurrentMinTilt => (int)Current < MinTilt.Length ? MinTilt[(int)Current] : 0f;

    readonly List<Uprootable> buildings = new();
    readonly List<GameObject> babelParts = new();
    readonly List<Person> entered = new();
    readonly List<GameObject> roads = new();
    readonly List<GameObject> grid = new();     // 사이버펑크 바닥의 네온 격자
    readonly List<Vector3> roadNodes = new();   // 길이 지나는 건물 앞 지점 (RootedRoot 기준)
    CubeWorld world;
    float doneTime;
    float stuckTime;        // 잔해가 남았는데 아무도 못 치우고 있는 시간
    bool advancing;
    int collected;          // 이번 시대에 인간이 치운 잔해 수
    bool towerOpen;         // 바벨탑을 짓기 시작함: 인간들이 탑 앞으로 모여든다
    bool doorReady;         // 1층이 다 지어져 문으로 들어갈 수 있음
    Transform babelRoot;
    Vector3 doorLocal;
    float towerTopLocal;
    float towerRadius = 1.6f;
    const float TouchReach = 0.45f;
    const float DoorReach = 0.6f;

    public int Entered => entered.Count;

    void Awake() => world = GetComponent<CubeWorld>();

    IReadOnlyList<Uprootable> Items => Current == Era.Trees ? world.Trees : buildings;
    public bool BuildingEra => Current >= Era.Wood && Current <= Era.Cyber;

    /// <summary>인간이 치워야 할 쓰러진 것들: 이 시대의 건물 + (건물 시대에) 나중에 심었다가 뽑힌 나무</summary>
    IEnumerable<Uprootable> Debris()
    {
        foreach (var item in Items)
            if (item && !item.Rooted) yield return item;
        if (!BuildingEra) yield break;
        foreach (var tree in world.Trees)
            if (tree && !tree.Rooted) yield return tree;
    }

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
        if (BuildingEra)
            foreach (var tree in world.Trees)
                if (tree && !tree.Rooted) debris++;
    }

    void Update()
    {
        if (advancing || Current >= Era.Babel) return;

        Count(out int standing, out int total, out int debris);

        // 인간이 한 명도 없거나, 세상 밖으로 튕겨 나갔거나, 한참 동안 아무도 못 닿으면 저절로 치운다.
        bool calm = !world.Quaking && world.TiltAngle < 20f;   // 인간이 걸을 수 있을 때만 센다
        stuckTime = debris > 0 ? (calm ? stuckTime + Time.deltaTime : stuckTime) : 0f;
        if (debris > 0)
            foreach (var item in new List<Uprootable>(Debris()))
                if (ActivePeople() == 0 || stuckTime > 15f || OutOfWorld(item)) Collect(item);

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
        bool toBabel = Current + 1 == Era.Babel;
        // 지난 시대의 길은 걷어낸다. 바벨탑으로 넘어갈 때는 네온 길·격자가 줄어드는 모습이
        // 새 줄이 깔리는 것처럼 보이므로, 움직임 없이 바로 지운다.
        foreach (var road in roads)
            if (road)
            {
                if (toBabel) Destroy(road);
                else road.AddComponent<PopOut>().delay = Random.Range(0f, 0.25f);
            }
        roads.Clear();
        roadNodes.Clear();
        if (toBabel)
        {
            foreach (var g in grid) if (g) Destroy(g);
            grid.Clear();
        }

        Current++;
        // 세상이 15% 커진다 (물체 크기는 그대로). 다 커질 때까지 기다렸다가 짓는다.
        world.GrowTo(Mathf.Pow(1.15f, (int)Current));
        world.Report();
        while (world.Growing) yield return null;

        if (Current == Era.Babel)
        {
            yield return BuildBabel();
        }
        else
        {
            // 사이버펑크 시대에는 땅이 네온 격자가 깔린 금속 바닥으로 바뀐다.
            if (Current == Era.Cyber) CyberGround();
            yield return new WaitForSeconds(0.3f);
            BuildEra(Current);
        }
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
    public bool TryGetGoal(Person person, Vector3 from, out Vector3 goal)
    {
        goal = default;
        if (towerOpen && babelRoot != null)
        {
            // 짓는 동안에는 문 앞에 모여 기다리고, 1층이 다 지어지면 문으로 들어간다.
            Vector3 spot = doorReady ? doorLocal : GatherSpot(person);
            goal = babelRoot.TransformPoint(Waypoint(babelRoot.InverseTransformPoint(from), spot));
            return true;
        }
        if (Current >= Era.Babel || advancing) return false;
        float best = float.MaxValue;
        foreach (var item in Debris())
        {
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
            if (!doorReady) return false;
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
        foreach (var item in Debris())
        {
            if (Vector3.ProjectOnPlane(ClosestPoint(item, from) - from, up).magnitude < TouchReach)
            {
                Collect(item);
                return false;
            }
        }
        return false;
    }

    /// <summary>탑 앞(문 쪽)에 반원으로 모여 설 자리. 인간마다 자리가 정해져 있다.</summary>
    Vector3 GatherSpot(Person person)
    {
        int id = 0;
        for (int i = 0; i < world.People.Count; i++) if (world.People[i] == person) id = i + 1;
        float u = (id * 0.618034f) % 1f;
        float v = (id * 0.414214f) % 1f;
        float angle = (-90f + (u - 0.5f) * 120f) * Mathf.Deg2Rad;
        float ring = towerRadius + 0.8f + v * 0.7f;
        return new Vector3(Mathf.Cos(angle) * ring, doorLocal.y, Mathf.Sin(angle) * ring);
    }

    /// <summary>
    /// 탑 뒤쪽에 있는 인간은 곧장 가면 벽에 막히므로, 탑을 빙 돌아 목표 쪽으로 가는 중간 지점을 준다.
    /// (탑 기준 좌표, 문은 -Z 방향)
    /// </summary>
    Vector3 Waypoint(Vector3 local, Vector3 spot)
    {
        Vector2 flat = new Vector2(local.x, local.z);
        float spotAngle = Mathf.Atan2(spot.z, spot.x) * Mathf.Rad2Deg;
        float myAngle = Mathf.Atan2(flat.y, flat.x) * Mathf.Rad2Deg;
        float diff = Mathf.DeltaAngle(myAngle, spotAngle);
        if (Mathf.Abs(diff) < 35f || flat.magnitude < 0.1f) return spot;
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

    bool OutOfWorld(Uprootable item)
    {
        Vector3 p = world.WorldRoot.InverseTransformPoint(item.transform.position);
        float h = CubeWorld.Half;
        return Mathf.Abs(p.x) > h || Mathf.Abs(p.z) > h || p.y < CubeWorld.GroundTop - 0.5f || p.y > h;
    }

    /// <summary>인간이 손댄 잔해: 다음 건물 재료로 가져간다 (작아지며 사라짐).</summary>
    void Collect(Uprootable item)
    {
        bool isTree = item.minTilt <= 0f;
        if (isTree) world.RemoveTree(item);
        else buildings.Remove(item);
        foreach (var c in item.GetComponents<Collider>()) c.enabled = false;
        item.gameObject.AddComponent<PopOut>();
        stuckTime = 0f;
        if (isTree && BuildingEra)
        {
            // 나중에 심은 나무를 치웠다 → 그 나무로 지금 시대의 건물을 하나 더 짓고 길을 잇는다.
            var building = BuildOne(Current, 0.5f, Occupied());
            Vector3 node = FrontOf(building.transform);
            if (roadNodes.Count > 0)
            {
                Vector3 nearest = roadNodes[0];
                foreach (var n in roadNodes)
                    if ((n - node).sqrMagnitude < (nearest - node).sqrMagnitude) nearest = n;
                RoadSegment(Current, nearest, node, 1.6f);
            }
            RoadJoint(Current, node, 1.6f);
            roadNodes.Add(node);
        }
        else collected++;
        world.Report();
    }

    /// <summary>지금 땅에 서 있는 나무·건물 자리 (새 건물이 겹치지 않게)</summary>
    List<Vector4> Occupied()
    {
        var occupied = new List<Vector4>();
        foreach (Transform child in world.RootedRoot)
            if (child.GetComponent<Uprootable>())
                occupied.Add(new Vector4(child.localPosition.x, 0f, child.localPosition.z, 0.6f));
        return occupied;
    }

    void BuildEra(Era era)
    {
        var occupied = Occupied();
        float last = 0f;
        for (int i = 0; i < CubeWorld.InitialTrees; i++)
        {
            float delay = i * 0.3f + Random.Range(0f, 0.15f);
            BuildOne(era, delay, occupied);
            last = Mathf.Max(last, delay);
        }
        BuildRoads(era, last + 1.1f);
    }

    Uprootable BuildOne(Era era, float delay, List<Vector4> occupied)
    {
        int index = (int)era;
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

            go.AddComponent<PopIn>().delay = delay;
            return uprootable;
        }
    }

    // =====================================================================
    //  길: 나무집 시대 흙길, 중세 돌길, 현대·사이버펑크 아스팔트
    // =====================================================================

    static Vector3 FrontOf(Transform building)
    {
        Vector3 p = building.localPosition + building.localRotation * new Vector3(0f, 0f, -0.75f);
        p.y = CubeWorld.GroundTop;
        return p;
    }

    /// <summary>건물 앞 지점들을 가장 짧게 잇는 길(최소 신장 트리)을 깐다.</summary>
    void BuildRoads(Era era, float delay)
    {
        foreach (var b in buildings)
            if (b && b.Rooted) roadNodes.Add(FrontOf(b.transform));
        int n = roadNodes.Count;
        if (n == 0) return;
        var linked = new bool[n];
        linked[0] = true;
        RoadJoint(era, roadNodes[0], delay);
        for (int k = 1; k < n; k++)
        {
            int from = -1, to = -1;
            float best = float.MaxValue;
            for (int i = 0; i < n; i++)
            {
                if (!linked[i]) continue;
                for (int j = 0; j < n; j++)
                {
                    if (linked[j]) continue;
                    float d = (roadNodes[i] - roadNodes[j]).sqrMagnitude;
                    if (d < best) { best = d; from = i; to = j; }
                }
            }
            linked[to] = true;
            float t = delay + k * 0.18f;
            RoadSegment(era, roadNodes[from], roadNodes[to], t);
            RoadJoint(era, roadNodes[to], t + 0.12f);
        }
    }

    GameObject RoadPart(PrimitiveType type, Transform parent, Vector3 position, Vector3 scale, Color color, bool neon = false)
    {
        var go = neon ? world.Neon(parent, position, scale, color) : world.Part(type, parent, position, scale, color);
        go.GetComponent<MeshRenderer>().shadowCastingMode = UnityEngine.Rendering.ShadowCastingMode.Off;
        return go;
    }

    static float RoadWidth(Era era) => era switch { Era.Wood => 0.42f, Era.Medieval => 0.5f, _ => 0.62f };
    static Color RoadColor(Era era) => era switch
    {
        Era.Wood => CubeWorld.Hex("#a7804f"),
        Era.Medieval => CubeWorld.Hex("#8c867b"),
        _ => CubeWorld.Hex("#35373d"),
    };

    Transform NewRoad(string name, Vector3 position, Quaternion rotation)
    {
        var road = new GameObject(name).transform;
        road.SetParent(world.RootedRoot, false);
        road.localPosition = position;
        road.localRotation = rotation;
        roads.Add(road.gameObject);
        return road;
    }

    static void Unfold(Transform road, float delay)
    {
        var pop = road.gameObject.AddComponent<PopIn>();
        pop.quiet = true;
        pop.speckTime = 0f;
        pop.growTime = 0.35f;
        pop.delay = delay;
    }

    /// <summary>바닥 전체에 은은한 네온 격자를 깐다 (세상 크기에 맞춰 다시 깐다).</summary>
    void CyberGround()
    {
        world.SetCyberGround(true);
        foreach (var g in grid) if (g) Destroy(g);
        grid.Clear();
        float half = CubeWorld.Half;
        int lines = Mathf.FloorToInt(half / 0.9f);
        float step = half / lines;
        Color[] colors = { CubeWorld.Hex("#1d8fb0"), CubeWorld.Hex("#7a2f8f") };
        int k = 0;
        for (int i = -lines + 1; i < lines; i++, k++)
        {
            float p = i * step;
            Color c = colors[(i & 1)];
            for (int axis = 0; axis < 2; axis++)
            {
                var line = new GameObject("GridLine").transform;
                line.SetParent(world.RootedRoot, false);
                line.localPosition = axis == 0 ? new Vector3(p, CubeWorld.GroundTop, 0f) : new Vector3(0f, CubeWorld.GroundTop, p);
                Vector3 size = axis == 0 ? new Vector3(0.025f, 0.004f, half * 2f) : new Vector3(half * 2f, 0.004f, 0.025f);
                RoadPart(PrimitiveType.Cube, line, new Vector3(0f, 0.002f, 0f), size, c, true);
                grid.Add(line.gameObject);
                Unfold(line, 0.05f * k);
            }
        }
    }

    /// <summary>길이 꺾이는 곳: 둥글게 메워 이음매를 감춘다.</summary>
    void RoadJoint(Era era, Vector3 at, float delay)
    {
        float w = RoadWidth(era);
        var road = NewRoad("RoadJoint", at, Quaternion.identity);
        RoadPart(PrimitiveType.Cylinder, road, new Vector3(0f, 0.006f, 0f), new Vector3(w, 0.005f, w), RoadColor(era));
        Unfold(road, delay);
    }

    void RoadSegment(Era era, Vector3 a, Vector3 b, float delay)
    {
        Vector3 d = b - a;
        d.y = 0f;
        float len = d.magnitude;
        if (len < 0.05f) return;
        float w = RoadWidth(era);
        Vector3 mid = (a + b) / 2f;
        mid.y = CubeWorld.GroundTop;
        var road = NewRoad("Road", mid, Quaternion.LookRotation(d / len));
        RoadPart(PrimitiveType.Cube, road, new Vector3(0f, 0.006f, 0f), new Vector3(w, 0.01f, len), RoadColor(era));
        const float mark = 0.014f;

        switch (era)
        {
            case Era.Wood:
                // 흙길: 수레바퀴 자국 두 줄과 군데군데 자갈
                foreach (float x in new[] { -0.1f, 0.1f })
                    RoadPart(PrimitiveType.Cube, road, new Vector3(x, mark, 0f), new Vector3(0.045f, 0.006f, len), CubeWorld.Hex("#8a6740"));
                for (float z = -len / 2f + 0.15f; z < len / 2f; z += Random.Range(0.25f, 0.5f))
                    RoadPart(PrimitiveType.Sphere, road, new Vector3(Random.Range(-w * 0.4f, w * 0.4f), 0.01f, z), new Vector3(0.05f, 0.02f, 0.05f), CubeWorld.Hex("#c9b08a"));
                break;

            case Era.Medieval:
            {
                // 돌길: 줄마다 엇갈려 깐 네모난 돌 + 양쪽 연석
                Color[] stones = { CubeWorld.Hex("#b9b2a5"), CubeWorld.Hex("#a59e91"), CubeWorld.Hex("#cbc4b6") };
                const float step = 0.14f;
                int row = 0;
                for (float z = -len / 2f + step / 2f; z < len / 2f; z += step, row++)
                {
                    float offset = row % 2 == 0 ? 0f : 0.07f;
                    for (int c = -1; c <= 1; c++)
                    {
                        float x = c * 0.14f + offset;
                        if (Mathf.Abs(x) > w / 2f - 0.07f) continue;
                        RoadPart(PrimitiveType.Cube, road, new Vector3(x, mark, z), new Vector3(0.12f, 0.012f, 0.115f), stones[Random.Range(0, stones.Length)]);
                    }
                }
                foreach (float x in new[] { -w / 2f, w / 2f })
                    RoadPart(PrimitiveType.Cube, road, new Vector3(x, 0.018f, 0f), new Vector3(0.05f, 0.03f, len), CubeWorld.Hex("#6e695f"));
                break;
            }

            default:
            {
                // 아스팔트: 양쪽 흰 선과 가운데 노란 점선 (사이버펑크는 네온)
                bool cyber = era == Era.Cyber;
                Color edge = cyber ? CubeWorld.Hex("#3ff2ff") : CubeWorld.Hex("#e9e9e4");
                Color center = cyber ? CubeWorld.Hex("#ff4fd8") : CubeWorld.Hex("#f2c230");
                foreach (float x in new[] { -w / 2f + 0.04f, w / 2f - 0.04f })
                    RoadPart(PrimitiveType.Cube, road, new Vector3(x, mark, 0f), new Vector3(0.025f, 0.006f, len), edge, cyber);
                for (float z = -len / 2f + 0.15f; z + 0.2f < len / 2f; z += 0.4f)
                    RoadPart(PrimitiveType.Cube, road, new Vector3(0f, mark, z + 0.1f), new Vector3(0.03f, 0.006f, 0.2f), center, cyber);
                break;
            }
        }
        Unfold(road, delay);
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
        // 짓기 시작하자마자 인간들이 탑 앞으로 모여든다.
        towerRadius = 1.6f;
        doorReady = false;
        towerOpen = true;
        world.Report();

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
            pop.delay = i * 0.75f;   // 인간들이 다 모여 들어갈 시간을 두고 천천히 쌓는다
            pop.speckTime = i == 0 ? 0.6f : 0.12f;
            if (i == 0) pop.onDone = () => doorReady = true;   // 1층이 서면 문으로 들어가기 시작
            last = pop.delay + pop.speckTime + pop.growTime;
        }
        towerTopLocal = tiers * tierHeight;

        // 탑이 다 쌓이고 모든 인간이 들어갈 때까지 기다린다.
        yield return new WaitForSeconds(last + 0.2f);
        world.Report();
        while (ActivePeople() > 0) yield return null;
        towerOpen = false;
        yield return new WaitForSeconds(0.8f);

        // 모두 들어갔다 → 마지막으로 섬뜩이가 옥상 해치로 올라와 정면을 째려보다가, 뛰어올라 태양을 쳐서 떨어뜨린다.
        yield return EerieStrike();

        // 태양이 땅에 부딪쳐 폭발하고 잠시 뒤, 세상을 붙잡던 틀이 전부 터져 나간다.
        float dropped = Time.time;
        while (!world.SunImpacted && Time.time - dropped < 4f) yield return null;
        yield return new WaitForSeconds(1.3f);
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

    /// <summary>
    /// 섬뜩이: 낮은 채도의 광택 있는 적갈색 체슬링. 바벨탑이 다 지어지면 반드시 옥상에 나타나
    /// 카메라 쪽을 째려본 뒤, 웅크렸다 뛰어올라 태양을 쳐서 떨어뜨리고 옥상에 다시 내려선다.
    /// </summary>
    IEnumerator EerieStrike()
    {
        float roof = towerTopLocal;
        const float size = 0.5f;               // 다른 체슬링의 절반: 옥상과 태양 사이에 겨우 선다
        const float half = 0.3f * size;        // 받침 바닥에서 몸 중심까지

        // 옥상 해치
        var hatch = world.Part(PrimitiveType.Cylinder, babelRoot, new Vector3(0f, roof + 0.005f, 0f), new Vector3(0.3f, 0.006f, 0.3f), CubeWorld.Hex("#2a1f16"));
        hatch.name = "EerieHatch";

        var eerie = new GameObject("Eerie").transform;
        eerie.SetParent(babelRoot, false);
        eerie.localScale = Vector3.one * size;
        var visual = new GameObject("Visual").transform;
        visual.SetParent(eerie, false);
        Color body = CubeWorld.Hex("#7a4b42");
        Color rim = Color.Lerp(body, Color.black, 0.25f);
        Material gloss = new Material(world.Mat(body)) { color = body };
        gloss.SetFloat("_Smoothness", 0.82f);
        gloss.SetFloat("_Glossiness", 0.82f);
        gloss.SetFloat("_Metallic", 0.08f);
        Material glossRim = new Material(gloss) { color = rim };
        void Piece(PrimitiveType type, Vector3 at, Vector3 scale, Material m)
        {
            var go = world.Part(type, visual, at, scale, body);
            go.GetComponent<MeshRenderer>().sharedMaterial = m;
        }
        Piece(PrimitiveType.Cylinder, new Vector3(0f, -0.28f, 0f), new Vector3(0.34f, 0.03f, 0.34f), glossRim);
        Piece(PrimitiveType.Cylinder, new Vector3(0f, -0.23f, 0f), new Vector3(0.26f, 0.025f, 0.26f), gloss);
        Piece(PrimitiveType.Cylinder, new Vector3(0f, -0.08f, 0f), new Vector3(0.17f, 0.13f, 0.17f), gloss);
        Piece(PrimitiveType.Sphere, new Vector3(0f, 0.06f, 0f), new Vector3(0.25f, 0.06f, 0.25f), glossRim);
        Piece(PrimitiveType.Sphere, new Vector3(0f, 0.19f, 0f), Vector3.one * 0.22f, gloss);
        // 화난 눈매: 안쪽 끝이 처진 가는 눈, 그 위로 더 기운 눈썹, 작은 동공. 몸과 비슷한 색이라 가까이 봐야 보인다.
        Color eyeColor = Color.Lerp(body, Color.white, 0.28f);
        Color dark = CubeWorld.Hex("#1c0a07");
        for (int side = -1; side <= 1; side += 2)
        {
            float yaw = side * 20f;
            var eyeRoot = new GameObject("Eye").transform;
            eyeRoot.SetParent(visual, false);
            eyeRoot.localPosition = new Vector3(0f, 0.19f, 0f);
            eyeRoot.localRotation = Quaternion.Euler(0f, yaw, 0f);
            var eye = world.Part(PrimitiveType.Sphere, eyeRoot, new Vector3(0f, -0.005f, 0.103f), new Vector3(0.055f, 0.017f, 0.02f), eyeColor);
            eye.transform.localRotation = Quaternion.Euler(0f, 0f, side * 22f);
            world.Part(PrimitiveType.Sphere, eyeRoot, new Vector3(0f, -0.006f, 0.111f), new Vector3(0.012f, 0.012f, 0.008f), dark);
            var brow = world.Part(PrimitiveType.Cube, eyeRoot, new Vector3(0f, 0.022f, 0.1f), new Vector3(0.06f, 0.008f, 0.012f), dark);
            brow.transform.localRotation = Quaternion.Euler(-12f, 0f, side * 30f);
        }

        Vector3 Stand(float lift) => new Vector3(0f, roof + half + lift, 0f);
        Quaternion FaceCamera()
        {
            Transform cam = world.mainCamera != null ? world.mainCamera.transform : null;
            if (cam == null) return Quaternion.identity;
            Vector3 local = babelRoot.InverseTransformPoint(cam.position) - Stand(0f);
            local.y = 0f;
            return local.sqrMagnitude < 1e-4f ? Quaternion.identity : Quaternion.LookRotation(local.normalized, Vector3.up);
        }

        // 옥상으로 올라오는 순간부터 카메라가 섬뜩이와 태양 사이로 줌인한다.
        world.FocusOn(eerie, 3.2f, 0.3f);

        // 1) 해치에서 슬금슬금 올라온다
        eerie.localPosition = Stand(-half * 2.2f);
        eerie.localRotation = FaceCamera();
        float t0 = Time.time;
        while (Time.time - t0 < 1.1f)
        {
            float k = Mathf.SmoothStep(0f, 1f, (Time.time - t0) / 1.1f);
            eerie.localPosition = Stand(Mathf.Lerp(-half * 2.2f, 0f, k));
            eerie.localRotation = Quaternion.Slerp(eerie.localRotation, FaceCamera(), 0.2f);
            yield return null;
        }
        hatch.SetActive(false);

        // 2) 정면을 째려본다: 다 올라온 뒤 웅크림까지 합쳐 딱 1.5초 뜸을 들인다
        t0 = Time.time;
        while (Time.time - t0 < 1.15f)
        {
            eerie.localRotation = Quaternion.Slerp(eerie.localRotation, FaceCamera(), 0.25f);
            yield return null;
        }

        // 3) 웅크린다
        Vector3 full = Vector3.one * size;
        t0 = Time.time;
        while (Time.time - t0 < 0.35f)
        {
            float k = (Time.time - t0) / 0.35f;
            eerie.localScale = new Vector3(full.x * (1f + 0.12f * k), full.y * (1f - 0.22f * k), full.z * (1f + 0.12f * k));
            eerie.localPosition = Stand(-half * 0.22f * k);
            yield return null;
        }

        // 4) 뛰어올라 태양을 친다
        float sunLocalY = babelRoot.InverseTransformPoint(world.SunPosition).y;
        float hitLift = Mathf.Max(0.12f, sunLocalY - 0.4f - (roof + half) - half + 0.06f);
        t0 = Time.time;
        while (Time.time - t0 < 0.16f)
        {
            float k = (Time.time - t0) / 0.16f;
            eerie.localScale = Vector3.Lerp(new Vector3(full.x * 1.12f, full.y * 0.78f, full.z * 1.12f), new Vector3(full.x * 0.9f, full.y * 1.18f, full.z * 0.9f), k);
            eerie.localPosition = Stand(Mathf.Lerp(-half * 0.22f, hitLift, 1f - (1f - k) * (1f - k)));
            yield return null;
        }
        world.DropSun();
        // 치는 순간 원래 시점으로 물러나 태양이 떨어지는 모습을 보여 준다 (태양을 따라가지는 않는다)
        world.ClearFocus();

        // 5) 옥상으로 떨어져 내려선다
        t0 = Time.time;
        while (Time.time - t0 < 0.35f)
        {
            float k = (Time.time - t0) / 0.35f;
            eerie.localPosition = Stand(Mathf.Lerp(hitLift, 0f, k * k));
            eerie.localScale = Vector3.Lerp(new Vector3(full.x * 0.9f, full.y * 1.18f, full.z * 0.9f), full, k);
            yield return null;
        }
        eerie.localPosition = Stand(0f);
        eerie.localScale = full;
    }

    public bool TowerOpen => towerOpen;
    /// <summary>지금 서 있는 바벨탑 (없으면 null). 폭발 때 산산조각 낸다.</summary>
    public Transform BabelRoot => babelRoot;

    /// <summary>세계 리셋: 처음(나무 시대)으로 되돌린다.</summary>
    public void ResetEra()
    {
        StopAllCoroutines();
        world.ClearFocus();
        advancing = false;
        doneTime = 0f;
        stuckTime = 0f;
        collected = 0;
        towerOpen = false;
        doorReady = false;
        babelRoot = null;
        foreach (var road in roads) if (road) Destroy(road);
        roads.Clear();
        roadNodes.Clear();
        foreach (var g in grid) if (g) Destroy(g);
        grid.Clear();
        world.SetCyberGround(false);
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
