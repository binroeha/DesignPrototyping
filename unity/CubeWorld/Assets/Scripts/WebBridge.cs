using System.Runtime.InteropServices;

/// <summary>Unity → 웹 페이지로 상태를 보낸다. (Assets/Plugins/WebGL/CubeWorldBridge.jslib)</summary>
public static class WebBridge
{
#if UNITY_WEBGL && !UNITY_EDITOR
    [DllImport("__Internal")] static extern void CubeWorldReport(string json);
    [DllImport("__Internal")] static extern void CubeWorldReady();
#endif

    public static void Report(string json)
    {
#if UNITY_WEBGL && !UNITY_EDITOR
        CubeWorldReport(json);
#endif
    }

    public static void Ready()
    {
#if UNITY_WEBGL && !UNITY_EDITOR
        CubeWorldReady();
#endif
    }
}
