/**
 * 화면 오른쪽 위의 작은 손잡이. 커서를 올리면(또는 눌러 포커스하면) 띠가 슥 나와서
 * 이 사이트가 참고한 디자인 시스템 설명과 PDF 내려받기 버튼을 보여 준다.
 */
export function DesignSystemTab() {
  const pdf = `${import.meta.env.BASE_URL}design-system.pdf`
  return (
    <aside className="ds-tab" aria-label="디자인 시스템">
      <button className="ds-tab-handle" type="button" aria-label="디자인 시스템 안내 열기">
        <span aria-hidden="true">DS</span>
      </button>
      <div className="ds-tab-band">
        <p className="ds-tab-eyebrow">- DESIGN SYSTEM -</p>
        <p className="ds-tab-text">
          이 사이트는 <strong>블루 아카이브 공식 웹사이트</strong>(bluearchive.nexon.com)를 분석해 정리한 디자인 시스템으로
          만들어졌습니다.
        </p>
        <a className="ds-tab-download" href={pdf} download="디자인프로토타입핑 디자인시스템.pdf">
          <span aria-hidden="true">↓</span> 디자인 시스템 PDF
        </a>
      </div>
    </aside>
  )
}
