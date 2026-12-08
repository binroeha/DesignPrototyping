// Unity WebGL 빌드(public/cubeworld)를 한 번만 불러와 같은 인스턴스를 계속 쓴다.

export type UnityInstance = {
  SendMessage: (gameObject: string, method: string, value?: string | number) => void
  Quit: () => Promise<void>
}

export type WorldState = {
  people: number
  fallen: number
  trees: number
  uprooted: number
  rocks: number
  tilt: number
  sun: number
  chaos: number
  zeroG: boolean
  camera: number
  quaking: boolean
}

type UnityConfig = Record<string, unknown>
declare global {
  interface Window {
    createUnityInstance?: (
      canvas: HTMLCanvasElement,
      config: UnityConfig,
      onProgress?: (progress: number) => void,
    ) => Promise<UnityInstance>
  }
}

const BUILD = `${import.meta.env.BASE_URL}cubeworld/Build/cubeworld`
const progressListeners = new Set<(progress: number) => void>()
let pending: Promise<UnityInstance> | null = null

export function onCubeWorldProgress(listener: (progress: number) => void) {
  progressListeners.add(listener)
  return () => {
    progressListeners.delete(listener)
  }
}

export function loadCubeWorld(canvas: HTMLCanvasElement): Promise<UnityInstance> {
  if (pending) return pending

  pending = new Promise<UnityInstance>((resolve, reject) => {
    const start = () => {
      if (!window.createUnityInstance) {
        reject(new Error('Unity 로더를 찾지 못했습니다.'))
        return
      }
      window
        .createUnityInstance(
          canvas,
          {
            dataUrl: `${BUILD}.data`,
            frameworkUrl: `${BUILD}.framework.js`,
            codeUrl: `${BUILD}.wasm`,
            streamingAssetsUrl: `${import.meta.env.BASE_URL}cubeworld/StreamingAssets`,
            companyName: 'DesignPrototyping',
            productName: 'CubeWorld',
            productVersion: '1.0',
            devicePixelRatio: Math.min(window.devicePixelRatio || 1, 2),
            matchWebGLToCanvasSize: true,
            showBanner: (message: string, type: string) => {
              if (type === 'error') console.error(message)
              else console.warn(message)
            },
          },
          (progress) => progressListeners.forEach((listener) => listener(progress)),
        )
        .then(resolve, reject)
    }

    if (window.createUnityInstance) {
      start()
      return
    }
    const script = document.createElement('script')
    script.src = `${BUILD}.loader.js`
    script.async = true
    script.onload = start
    script.onerror = () => reject(new Error('Unity 로더를 불러오지 못했습니다.'))
    document.body.appendChild(script)
  }).catch((error: unknown) => {
    pending = null
    throw error
  })

  return pending
}
