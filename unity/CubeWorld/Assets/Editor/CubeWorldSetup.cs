using System;
using System.IO;
using UnityEditor;
using UnityEditor.Build;
using UnityEditor.SceneManagement;
using UnityEngine;
using UnityEngine.Rendering;

/// <summary>
/// 씬과 머티리얼을 자동으로 만들고 WebGL로 빌드한다.
///
/// 메뉴: CubeWorld ▸ Rebuild Scene / Build WebGL
/// 터미널:
///   Unity -batchmode -quit -projectPath unity/CubeWorld -buildTarget WebGL \
///         -executeMethod CubeWorldSetup.BuildWebGL
/// 결과물은 사이트의 public/cubeworld 에 들어간다.
/// </summary>
public static class CubeWorldSetup
{
    const string ScenePath = "Assets/Scenes/Main.unity";
    const string MaterialDir = "Assets/Materials";

    [MenuItem("CubeWorld/Rebuild Scene")]
    public static void RebuildScene()
    {
        Directory.CreateDirectory("Assets/Scenes");
        Directory.CreateDirectory(MaterialDir);

        var opaque = SaveMaterial("Opaque", CreateOpaque());
        var glass = SaveMaterial("Glass", CreateGlass());
        var sun = SaveMaterial("Sun", new Material(Shader.Find("Unlit/Color")) { color = new Color(1f, 0.8f, 0.4f) });
        var glow = SaveMaterial("SunGlow", new Material(Shader.Find("Legacy Shaders/Particles/Additive")));

        var scene = EditorSceneManager.NewScene(NewSceneSetup.EmptyScene, NewSceneMode.Single);

        var cameraObject = new GameObject("Main Camera") { tag = "MainCamera" };
        var camera = cameraObject.AddComponent<Camera>();
        camera.clearFlags = CameraClearFlags.SolidColor;
        camera.backgroundColor = new Color(0.87f, 0.9f, 0.95f);
        camera.fieldOfView = 36f;
        camera.nearClipPlane = 0.1f;
        camera.farClipPlane = 80f;
        camera.allowMSAA = true;
        cameraObject.transform.position = new Vector3(0f, 4.6f, -22f);
        cameraObject.transform.LookAt(new Vector3(0f, -0.3f, 0f));

        var lightObject = new GameObject("Key Light");
        var light = lightObject.AddComponent<Light>();
        light.type = LightType.Directional;
        light.intensity = 0.7f;
        light.color = new Color(1f, 0.97f, 0.92f);
        // 그림자는 상자 속 태양만 드리운다.
        light.shadows = LightShadows.None;
        light.shadowStrength = 0.55f;
        lightObject.transform.rotation = Quaternion.Euler(55f, -35f, 0f);

        var worldObject = new GameObject("CubeWorld");
        var world = worldObject.AddComponent<CubeWorld>();
        world.opaqueMaterial = opaque;
        world.glassMaterial = glass;
        world.sunMaterial = sun;
        world.glowMaterial = glow;
        world.mainCamera = camera;
        world.keyLight = light;

        RenderSettings.ambientMode = AmbientMode.Flat;
        RenderSettings.skybox = null;

        EditorSceneManager.SaveScene(scene, ScenePath);
        EditorBuildSettings.scenes = new[] { new EditorBuildSettingsScene(ScenePath, true) };
        AssetDatabase.SaveAssets();
        Debug.Log("[CubeWorld] Scene rebuilt.");
    }

    [MenuItem("CubeWorld/Build WebGL")]
    public static void BuildWebGL()
    {
        try
        {
            RebuildScene();

            PlayerSettings.companyName = "DesignPrototyping";
            PlayerSettings.productName = "CubeWorld";
            PlayerSettings.runInBackground = true;
            // GitHub Pages는 .br/.gz에 Content-Encoding을 붙이지 않으므로 압축하지 않는다.
            PlayerSettings.WebGL.compressionFormat = WebGLCompressionFormat.Disabled;
            PlayerSettings.WebGL.decompressionFallback = false;
            PlayerSettings.WebGL.nameFilesAsHashes = false;
            PlayerSettings.WebGL.template = "APPLICATION:Minimal";
            PlayerSettings.WebGL.exceptionSupport = WebGLExceptionSupport.ExplicitlyThrownExceptionsOnly;
            PlayerSettings.SetManagedStrippingLevel(NamedBuildTarget.WebGL, ManagedStrippingLevel.Low);

            string output = Path.GetFullPath(Path.Combine(Application.dataPath, "../../../public/cubeworld"));
            string[] args = Environment.GetCommandLineArgs();
            for (int i = 0; i < args.Length - 1; i++)
                if (args[i] == "-output") output = Path.GetFullPath(args[i + 1]);

            var options = new BuildPlayerOptions
            {
                scenes = new[] { ScenePath },
                locationPathName = output,
                target = BuildTarget.WebGL,
                options = BuildOptions.None,
            };
            var report = BuildPipeline.BuildPlayer(options);
            Debug.Log($"[CubeWorld] Build {report.summary.result} → {output} ({report.summary.totalSize / 1024 / 1024} MB)");
            if (Application.isBatchMode)
                EditorApplication.Exit(report.summary.result == UnityEditor.Build.Reporting.BuildResult.Succeeded ? 0 : 1);
        }
        catch (Exception error)
        {
            Debug.LogException(error);
            if (Application.isBatchMode) EditorApplication.Exit(1);
        }
    }

    static Material CreateOpaque()
    {
        var material = new Material(Shader.Find("Standard"));
        material.SetFloat("_Glossiness", 0.12f);
        material.SetFloat("_Metallic", 0f);
        material.enableInstancing = true;
        return material;
    }

    static Material CreateGlass()
    {
        var material = new Material(Shader.Find("Standard"));
        // Standard 셰이더의 Fade 모드
        material.SetFloat("_Mode", 2f);
        material.SetOverrideTag("RenderType", "Transparent");
        material.SetInt("_SrcBlend", (int)BlendMode.SrcAlpha);
        material.SetInt("_DstBlend", (int)BlendMode.OneMinusSrcAlpha);
        material.SetInt("_ZWrite", 0);
        material.DisableKeyword("_ALPHATEST_ON");
        material.EnableKeyword("_ALPHABLEND_ON");
        material.DisableKeyword("_ALPHAPREMULTIPLY_ON");
        material.renderQueue = (int)RenderQueue.Transparent;
        material.color = new Color(0.86f, 0.94f, 1f, 0.1f);
        material.SetFloat("_Glossiness", 0.92f);
        return material;
    }

    static Material SaveMaterial(string name, Material material)
    {
        string path = $"{MaterialDir}/{name}.mat";
        var existing = AssetDatabase.LoadAssetAtPath<Material>(path);
        if (existing != null)
        {
            existing.shader = material.shader;
            existing.CopyPropertiesFromMaterial(material);
            existing.shaderKeywords = material.shaderKeywords;
            existing.renderQueue = material.renderQueue;
            existing.enableInstancing = material.enableInstancing;
            EditorUtility.SetDirty(existing);
            return existing;
        }
        AssetDatabase.CreateAsset(material, path);
        return material;
    }
}
