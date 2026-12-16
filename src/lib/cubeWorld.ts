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
  /** 문명 단계: 0 나무, 1 나무집, 2 중세, 3 아파트, 4 사이버펑크, 5 바벨탑, 6 우주 탈출 */
  era: number
  /** 지금 시대에 아직 서 있는 나무/건물 수 */
  standing: number
  total: number
  /** 지금 시대 건물을 무너뜨리는 데 필요한 최소 기울기(도) */
  minTilt: number
  sunFallen: boolean
  /** 태양이 한 번이라도 켜져서 황무지에 생명이 깨어났는지 */
  bloomed?: boolean
  escaping: boolean
  /** 세상을 붙잡던 틀과 유리가 터져 나갔는지 */
  exploded?: boolean
  /** 무너졌지만 아직 체슬링이 치우지 않은 잔해 수 */
  debris: number
  /** 바벨탑에 들어간 체슬링 수 */
  entered: number
  /** 세상 크기 배율 (단계마다 1.15배) */
  scale: number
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
// 빌드 내용 해시 (vite.config.ts). 새로 빌드하면 주소가 바뀌어 예전 캐시를 쓰지 않는다.
const VERSION = `?v=${__CUBEWORLD_VERSION__}`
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
            dataUrl: `${BUILD}.data${VERSION}`,
            frameworkUrl: `${BUILD}.framework.js${VERSION}`,
            codeUrl: `${BUILD}.wasm${VERSION}`,
            streamingAssetsUrl: `${import.meta.env.BASE_URL}cubeworld/StreamingAssets`,
            companyName: 'DesignPrototyping',
            productName: 'CubeWorld',
            productVersion: '1.0',
            // Unity 자체 IndexedDB 캐시는 쓰지 않는다. 버전 주소와 브라우저 HTTP 캐시만으로 충분하다.
            cacheControl: () => 'no-store',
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
    script.src = `${BUILD}.loader.js${VERSION}`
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
