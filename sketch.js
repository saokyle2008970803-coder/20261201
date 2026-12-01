// 宣告變數記錄上一幀的時間，用於計算平滑動畫的時間差
let lastTime = 0;

// p5.js 的初始化設定函式
function setup() {
  // 建立一個迷你的 p5 畫布並隱藏，避免 noCanvas() 在部分環境造成異常
  const p5Canvas = createCanvas(10, 10);
  // 隱藏 p5 的 2D 畫布，視覺畫面完全交由 Three.js 負責
  p5Canvas.hide();
  // 呼叫 scene.js 的函式初始化 Three.js 3D 場景
  initThreeScene();
  // 記錄起始時間（單位：秒）
  lastTime = millis() / 1000;
}

// p5.js 的主繪圖迴圈
function draw() {
  // 取得目前時間（單位：秒）
  const now = millis() / 1000;
  // 計算距離上一幀經過的時間，並限制最大值避免分頁切換時跳動過大
  const dt = Math.min(now - lastTime, 0.1);
  // 更新上一幀時間
  lastTime = now;

  // 若場景與攝影機已準備好，更新波浪、鍵盤鏡頭、路人並渲染 3D 畫面
  if (typeof updateTravelers === 'function' && renderer && scene && camera) {
    // 更新海面波浪起伏效果
    if (typeof updateWaterWaves === 'function') updateWaterWaves(now);
    // 更新 WASD / 方向鍵鏡頭移動
    if (typeof updateKeyboardCamera === 'function') updateKeyboardCamera(dt);
    // 更新走路與騎腳踏車路人的移動、手腳關節擺動與寵物跟隨
    updateTravelers(dt);
    // 渲染當前 3D 場景
    renderer.render(scene, camera);
  }
}

// p5.js 滑鼠滾輪事件：調整 viewSize 並更新透視攝影機距離
function mouseWheel(event) {
  // 根據滾輪捲動量增減 viewSize
  viewSize += event.delta * 0.015;
  // 限制 viewSize 介於 10 到 65 之間
  viewSize = constrain(viewSize, 10, 65);
  // 立即更新攝影機位置
  if (typeof updateCameraPosition === 'function') {
    updateCameraPosition();
  }
  // 阻止瀏覽器預設捲動行為
  return false;
}

// p5.js 視窗大小改變事件：同步更新攝影機比例與渲染器尺寸
function windowResized() {
  // 確保攝影機與渲染器都已建立
  if (camera && renderer) {
    // 更新透視攝影機寬高比
    camera.aspect = window.innerWidth / window.innerHeight;
    // 重新計算投影矩陣
    camera.updateProjectionMatrix();
    // 調整 Three.js 畫布大小至全視窗
    renderer.setSize(window.innerWidth, window.innerHeight);
  }
}