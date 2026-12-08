mergeInto(LibraryManager.library, {
  // 세계 상태(인구, 기울기, 태양 밝기 등)를 페이지에 이벤트로 알린다.
  CubeWorldReport: function (jsonPtr) {
    var json = UTF8ToString(jsonPtr);
    try {
      window.dispatchEvent(new CustomEvent('cubeworld:state', { detail: JSON.parse(json) }));
    } catch (error) {
      console.error('CubeWorld 상태를 읽지 못했습니다.', error);
    }
  },
  CubeWorldReady: function () {
    window.dispatchEvent(new CustomEvent('cubeworld:ready'));
  },
});
