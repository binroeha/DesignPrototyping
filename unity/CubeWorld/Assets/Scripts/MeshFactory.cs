using System.Collections.Generic;
using UnityEngine;

/// <summary>원뿔(소나무 잎), 각진 바위 같은 단순한 로우폴리 메시를 코드로 만든다.</summary>
public static class MeshFactory
{
    static Mesh cone;

    /// <summary>밑면 반지름 0.5, 높이 1, 밑면 중심이 원점인 각진 원뿔.</summary>
    public static Mesh Cone()
    {
        if (cone != null) return cone;
        const int segments = 9;
        var vertices = new List<Vector3>();
        var triangles = new List<int>();
        Vector3 apex = new Vector3(0f, 1f, 0f);
        for (int i = 0; i < segments; i++)
        {
            float a0 = i * Mathf.PI * 2f / segments;
            float a1 = (i + 1) * Mathf.PI * 2f / segments;
            Vector3 p0 = new Vector3(Mathf.Cos(a0) * 0.5f, 0f, Mathf.Sin(a0) * 0.5f);
            Vector3 p1 = new Vector3(Mathf.Cos(a1) * 0.5f, 0f, Mathf.Sin(a1) * 0.5f);
            // 옆면
            int b = vertices.Count;
            vertices.Add(p0); vertices.Add(apex); vertices.Add(p1);
            triangles.Add(b); triangles.Add(b + 1); triangles.Add(b + 2);
            // 밑면
            b = vertices.Count;
            vertices.Add(Vector3.zero); vertices.Add(p0); vertices.Add(p1);
            triangles.Add(b); triangles.Add(b + 1); triangles.Add(b + 2);
        }
        cone = Build("Cone", vertices, triangles);
        return cone;
    }

    static Mesh prism;

    /// <summary>박공지붕용 삼각기둥. 폭(x)·깊이(z) 1, 높이 1, 용마루는 z축 방향, 밑면 중심이 원점.</summary>
    public static Mesh Prism()
    {
        if (prism != null) return prism;
        Vector3 a = new(-0.5f, 0f, -0.5f), b = new(0.5f, 0f, -0.5f), c = new(0f, 1f, -0.5f);
        Vector3 a2 = new(-0.5f, 0f, 0.5f), b2 = new(0.5f, 0f, 0.5f), c2 = new(0f, 1f, 0.5f);
        Vector3[][] faces =
        {
            new[] { a, c, b }, new[] { a2, b2, c2 },        // 앞뒤 삼각형
            new[] { a, a2, c2 }, new[] { a, c2, c },         // 왼쪽 경사면
            new[] { b, c, c2 }, new[] { b, c2, b2 },         // 오른쪽 경사면
            new[] { a, b, b2 }, new[] { a, b2, a2 },         // 밑면
        };
        var vertices = new List<Vector3>();
        var triangles = new List<int>();
        foreach (var f in faces)
        {
            int i = vertices.Count;
            vertices.AddRange(f);
            triangles.Add(i); triangles.Add(i + 1); triangles.Add(i + 2);
        }
        prism = Build("Prism", vertices, triangles);
        return prism;
    }

    /// <summary>정이십면체 꼭짓점을 무작위로 흔들어 만든 각진 바위. 반지름 약 0.5.</summary>
    public static Mesh Rock(int seed)
    {
        var random = new System.Random(seed);
        float t = (1f + Mathf.Sqrt(5f)) / 2f;
        Vector3[] p =
        {
            new(-1, t, 0), new(1, t, 0), new(-1, -t, 0), new(1, -t, 0),
            new(0, -1, t), new(0, 1, t), new(0, -1, -t), new(0, 1, -t),
            new(t, 0, -1), new(t, 0, 1), new(-t, 0, -1), new(-t, 0, 1),
        };
        for (int i = 0; i < p.Length; i++)
        {
            float jitter = 0.78f + (float)random.NextDouble() * 0.36f;
            p[i] = p[i].normalized * 0.5f * jitter;
        }
        int[] faces =
        {
            0, 11, 5, 0, 5, 1, 0, 1, 7, 0, 7, 10, 0, 10, 11,
            1, 5, 9, 5, 11, 4, 11, 10, 2, 10, 7, 6, 7, 1, 8,
            3, 9, 4, 3, 4, 2, 3, 2, 6, 3, 6, 8, 3, 8, 9,
            4, 9, 5, 2, 4, 11, 6, 2, 10, 8, 6, 7, 9, 8, 1,
        };
        var vertices = new List<Vector3>();
        var triangles = new List<int>();
        for (int i = 0; i < faces.Length; i += 3)
        {
            int b = vertices.Count;
            vertices.Add(p[faces[i]]); vertices.Add(p[faces[i + 1]]); vertices.Add(p[faces[i + 2]]);
            triangles.Add(b); triangles.Add(b + 1); triangles.Add(b + 2);
        }
        return Build("Rock", vertices, triangles);
    }

    static Mesh Build(string name, List<Vector3> vertices, List<int> triangles)
    {
        var mesh = new Mesh { name = name };
        mesh.SetVertices(vertices);
        mesh.SetTriangles(triangles, 0);
        // 꼭짓점을 면마다 따로 두었으므로 면 단위로 평평하게 음영이 진다.
        mesh.RecalculateNormals();
        mesh.RecalculateBounds();
        return mesh;
    }

    /// <summary>가운데가 밝고 가장자리로 갈수록 투명해지는 둥근 빛 번짐 텍스처.</summary>
    public static Texture2D GlowTexture()
    {
        const int size = 64;
        var texture = new Texture2D(size, size, TextureFormat.RGBA32, false) { wrapMode = TextureWrapMode.Clamp };
        for (int y = 0; y < size; y++)
        {
            for (int x = 0; x < size; x++)
            {
                float dx = (x + 0.5f) / size * 2f - 1f;
                float dy = (y + 0.5f) / size * 2f - 1f;
                float d = Mathf.Clamp01(1f - Mathf.Sqrt(dx * dx + dy * dy));
                float a = d * d * d;
                texture.SetPixel(x, y, new Color(a, a, a, a));
            }
        }
        texture.Apply();
        return texture;
    }
}
