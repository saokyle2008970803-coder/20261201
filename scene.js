// 宣告 Three.js 核心變數：場景、透視攝影機、WebGL 渲染器與方向光
let scene, camera, renderer, dirLight;
// 宣告視角縮放參數 viewSize（數值越大攝影機拉越遠）
let viewSize = 28;
// 宣告陣列存放所有走路與騎腳踏車的路人
let travelers = [];
// 宣告鏡頭注視中心點，支援鏡頭平移移動
let cameraTarget = new THREE.Vector3(0, 0, 0);
// 宣告鏡頭水平與垂直角度偏移量，支援鏡頭環繞移動
let cameraYaw = Math.PI / 4;
// 宣告鏡頭仰角（弧度）
let cameraPitch = 0.62;
// 宣告水面網格與原始頂點座標陣列，用於製作海面波浪動畫
let waterMesh, waterBasePositions;
// 宣告拖曳鏡頭的狀態變數
let isDraggingCamera = false;
// 宣告上一幀滑鼠 X 座標
let lastPointerX = 0;
// 宣告上一幀滑鼠 Y 座標
let lastPointerY = 0;
// 宣告鍵盤按鍵狀態表，用於 WASD / 方向鍵移動鏡頭
const keysPressed = {};

// 初始化 Three.js 3D 場景的主函式
function initThreeScene() {
  // 確認 THREE 函式庫已經成功載入，若未載入則在主控台提示並停止
  if (typeof THREE === 'undefined') {
    // 輸出錯誤訊息到主控台
    console.error('找不到 THREE 物件，請確認 index.html 已正確引入 Three.js。');
    // 中止初始化
    return;
  }

  // 建立 3D 場景
  scene = new THREE.Scene();
  // 設定天空與背景為淡藍色
  scene.background = new THREE.Color(0xdaf0ff);
  // 設定淡藍色霧氣讓遠方水面過渡更自然
  scene.fog = new THREE.Fog(0xdaf0ff, 50, 120);

  // 取得目前視窗寬度（保底為 1）
  const width = Math.max(window.innerWidth, 1);
  // 取得目前視窗高度（保底為 1）
  const height = Math.max(window.innerHeight, 1);
  // 建立透視攝影機
  camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 1000);
  // 設定攝影機位於右上方斜俯視位置
  updateCameraPosition();

  // 建立 WebGL 渲染器並開啟抗鋸齒
  renderer = new THREE.WebGLRenderer({ antialias: true });
  // 設定渲染器尺寸為整個視窗
  renderer.setSize(width, height);
  // 設定裝置像素比以保持畫面清晰
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  // 啟用陰影渲染
  renderer.shadowMap.enabled = true;
  // 使用 PCFSoftShadowMap 產生柔和陰影
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  // 設定渲染畫布樣式為固定滿版
  renderer.domElement.style.position = 'fixed';
  // 貼齊視窗左上角 X = 0
  renderer.domElement.style.left = '0';
  // 貼齊視窗左上角 Y = 0
  renderer.domElement.style.top = '0';
  // 確保畫布位於背景層但不被遮擋
  renderer.domElement.style.zIndex = '0';
  // 將 Three.js 畫布加入網頁 body
  document.body.appendChild(renderer.domElement);

  // 綁定滑鼠拖曳、鍵盤與帽子控制 UI 事件
  setupCameraControls();

  // 建立環境光提供柔和基礎照明
  const ambientLight = new THREE.AmbientLight(0xffffff, 0.7);
  // 將環境光加入場景
  scene.add(ambientLight);

  // 建立方向光模擬右上方陽光並投射柔和陰影
  dirLight = new THREE.DirectionalLight(0xfffdf7, 0.85);
  // 設定光源在右上方斜向照射
  dirLight.position.set(24, 42, 24);
  // 開啟方向光投射陰影
  dirLight.castShadow = true;
  // 設定陰影貼圖寬度解析度
  dirLight.shadow.mapSize.width = 2048;
  // 設定陰影貼圖高度解析度
  dirLight.shadow.mapSize.height = 2048;
  // 設定陰影計算區域半徑，完整涵蓋三座平台
  const shadowBound = 35;
  // 設定陰影相機左邊界
  dirLight.shadow.camera.left = -shadowBound;
  // 設定陰影相機右邊界
  dirLight.shadow.camera.right = shadowBound;
  // 設定陰影相機上邊界
  dirLight.shadow.camera.top = shadowBound;
  // 設定陰影相機下邊界
  dirLight.shadow.camera.bottom = -shadowBound;
  // 設定陰影相機近裁剪面
  dirLight.shadow.camera.near = 1;
  // 設定陰影相機遠裁剪面
  dirLight.shadow.camera.far = 120;
  // 微調陰影 bias 減少自我陰影條紋
  dirLight.shadow.bias = -0.0005;
  // 將方向光加入場景
  scene.add(dirLight);

  // 建立淡藍色波浪水面與三塊方形平台
  createWaterAndPlatforms();
  // 建立連接平台的橋樑與黃色欄杆
  createBridges();
  // 建立低多邊形樹、長椅與路燈
  populateProps();
  // 建立走路與騎腳踏車的路人
  createTravelers();
  // 建立右上角「角色是否戴帽子」控制面板
  createHatControlUI();
}

// 設定鏡頭拖曳平移／環繞與鍵盤控制監聽器
function setupCameraControls() {
  // 監聽渲染畫布滑鼠按下事件
  renderer.domElement.addEventListener('pointerdown', e => {
    // 記錄開始拖曳狀態
    isDraggingCamera = true;
    // 記錄起始滑鼠 X 座標
    lastPointerX = e.clientX;
    // 記錄起始滑鼠 Y 座標
    lastPointerY = e.clientY;
    // 擷取指標避免拖出視窗中斷
    renderer.domElement.setPointerCapture(e.pointerId);
  });

  // 監聽滑鼠移動事件：左鍵環繞/移動視角，右鍵或 Shift+左鍵直接平移鏡頭中心
  renderer.domElement.addEventListener('pointermove', e => {
    // 若未在拖曳則不處理
    if (!isDraggingCamera) return;
    // 計算水平與垂直位移量
    const dx = e.clientX - lastPointerX;
    // 計算垂直位移量
    const dy = e.clientY - lastPointerY;
    // 更新上一幀座標
    lastPointerX = e.clientX;
    // 更新上一幀座標
    lastPointerY = e.clientY;

    // 按住右鍵或 Shift 時平移鏡頭注視中心點（cameraTarget）
    if (e.buttons === 2 || e.shiftKey) {
      // 計算攝影機右方單位向量
      const right = new THREE.Vector3();
      // 計算攝影機前方單位向量
      const forward = new THREE.Vector3();
      // 從攝影機矩陣取出右向量
      camera.matrixWorld.extractBasis(right, new THREE.Vector3(), forward);
      // 投影到水平 XZ 平面並單位化
      right.y = 0;
      // 單位化右向量
      right.normalize();
      // 投影到水平 XZ 平面並單位化（注意 Three.js 相機前方為 -Z）
      forward.set(-forward.x, 0, -forward.z).normalize();
      // 依 viewSize 調整平移靈敏度
      const panSpeed = viewSize * 0.0022;
      // 沿水平右方與前後方向移動鏡頭中心點
      cameraTarget.addScaledVector(right, -dx * panSpeed);
      // 沿前後方向移動鏡頭中心點
      cameraTarget.addScaledVector(forward, dy * panSpeed);
    } else {
      // 拖曳左鍵調整鏡頭水平方位角與仰角
      cameraYaw -= dx * 0.006;
      // 限制仰角介於 0.2 弧度至 1.35 弧度之間避免翻轉
      cameraPitch = Math.max(0.2, Math.min(1.35, cameraPitch + dy * 0.005));
    }

    // 更新攝影機位置與朝向
    updateCameraPosition();
  });

  // 監聽滑鼠放開事件結束拖曳
  renderer.domElement.addEventListener('pointerup', e => {
    // 結束拖曳狀態
    isDraggingCamera = false;
    // 釋放指標擷取
    if (renderer.domElement.hasPointerCapture(e.pointerId)) {
      // 釋放指標
      renderer.domElement.releasePointerCapture(e.pointerId);
    }
  });

  // 停用畫布右鍵預設選單，方便右鍵平移鏡頭
  renderer.domElement.addEventListener('contextmenu', e => e.preventDefault());

  // 監聽鍵盤按下事件
  window.addEventListener('keydown', e => {
    // 記錄按下的按鍵小寫名稱
    keysPressed[e.key.toLowerCase()] = true;
  });

  // 監聽鍵盤放開事件
  window.addEventListener('keyup', e => {
    // 清除放開的按鍵狀態
    keysPressed[e.key.toLowerCase()] = false;
  });
}

// 每幀透過鍵盤 WASD 或方向鍵移動鏡頭中心點
function updateKeyboardCamera(dt) {
  // 確保攝影機已初始化
  if (!camera) return;
  // 計算移動速度（隨 viewSize 放大而加快）
  const moveSpeed = viewSize * 0.65 * dt;
  // 計算前後與左右移動量
  let moveForward = 0;
  // 左右移動量
  let moveRight = 0;

  // 判斷 W / 向上鍵
  if (keysPressed['w'] || keysPressed['arrowup']) moveForward += 1;
  // 判斷 S / 向下鍵
  if (keysPressed['s'] || keysPressed['arrowdown']) moveForward -= 1;
  // 判斷 A / 向左鍵
  if (keysPressed['a'] || keysPressed['arrowleft']) moveRight -= 1;
  // 判斷 D / 向右鍵
  if (keysPressed['d'] || keysPressed['arrowright']) moveRight += 1;

  // 若有移動輸入則更新 cameraTarget 與攝影機位置
  if (moveForward !== 0 || moveRight !== 0) {
    // 取得攝影機水平右方向
    const right = new THREE.Vector3();
    // 取得攝影機水平前方向
    const forward = new THREE.Vector3();
    // 抽取基底向量
    camera.matrixWorld.extractBasis(right, new THREE.Vector3(), forward);
    // 水平化右向量
    right.y = 0;
    // 單位化
    right.normalize();
    // 水平化前向量
    forward.set(-forward.x, 0, -forward.z).normalize();

    // 更新鏡頭注視中心點
    cameraTarget.addScaledVector(right, moveRight * moveSpeed);
    // 更新前後位移
    cameraTarget.addScaledVector(forward, moveForward * moveSpeed);
    // 同步更新攝影機座標
    updateCameraPosition();
  }
}

// 依 viewSize、角度與 cameraTarget 更新透視攝影機位置與縮放
function updateCameraPosition() {
  // 若攝影機尚未建立則直接返回
  if (!camera) return;
  // 計算球座標下的水平半徑與垂直高度
  const dist = viewSize * 1.65;
  // 水平投影半徑
  const horizDist = dist * Math.cos(cameraPitch);
  // 垂直高度差
  const vertDist = dist * Math.sin(cameraPitch);

  // 計算攝影機相對於 cameraTarget 的偏移量
  const offsetX = horizDist * Math.sin(cameraYaw);
  // 計算 Y 偏移量
  const offsetY = vertDist;
  // 計算 Z 偏移量
  const offsetZ = horizDist * Math.cos(cameraYaw);

  // 設定攝影機位置為中心點加上偏移量
  camera.position.set(
    cameraTarget.x + offsetX,
    cameraTarget.y + offsetY,
    cameraTarget.z + offsetZ
  );
  // 讓攝影機注視目前的 cameraTarget
  camera.lookAt(cameraTarget);
}

// 使用 p5.js 繪製黃黑斜條紋並轉為 Three.js 貼圖
function createHazardTexture() {
  // 建立 p5 離屏畫布（128x128）
  const pg = createGraphics(128, 128);
  // 繪製警示黃底色
  pg.background(255, 204, 0);
  // 設定深黑色填充
  pg.fill(35, 35, 35);
  // 取消邊框線
  pg.noStroke();
  // 迴圈繪製斜向黑色條紋
  for (let i = -128; i < 256; i += 32) {
    // 繪製平行四邊形斜條紋
    pg.quad(i, 0, i + 16, 0, i - 112, 128, i - 128, 128);
  }
  // 建立原生 HTML Canvas 複製 p5 畫布內容
  const rawCanvas = document.createElement('canvas');
  // 設定原生畫布寬度
  rawCanvas.width = 128;
  // 設定原生畫布高度
  rawCanvas.height = 128;
  // 複製影像至原生畫布
  rawCanvas.getContext('2d').drawImage(pg.elt, 0, 0);
  // 移除暫存的 p5 離屏畫布
  pg.remove();

  // 使用原生 Canvas 建立 Three.js 貼圖
  const tex = new THREE.CanvasTexture(rawCanvas);
  // 設定水平重複平鋪
  tex.wrapS = THREE.RepeatWrapping;
  // 設定垂直重複平鋪
  tex.wrapT = THREE.RepeatWrapping;
  // 設定水平重複次數讓斜條紋密度適中
  tex.repeat.set(6, 1);
  // 標記貼圖需要更新上傳 GPU
  tex.needsUpdate = true;
  // 回傳黃黑斜條紋貼圖
  return tex;
}

// 建立淡藍色波浪水面與三塊方形平台
function createWaterAndPlatforms() {
  // 建立具有 120x120 細分段落的大型水面平面幾何體，以呈現海面波浪起伏
  const waterGeo = new THREE.PlaneGeometry(300, 300, 120, 120);
  // 旋轉平面使其水平朝上（PlaneGeometry 原本在 XY 平面，旋轉 -90 度後法線朝 +Y）
  waterGeo.rotateX(-Math.PI / 2);
  // 備份原始頂點座標供波浪動畫計算基準
  waterBasePositions = new Float32Array(waterGeo.attributes.position.array);

  // 建立淡藍色水面標準材質（開啟 flatShading 讓低多邊形波浪切面更立體）
  const waterMat = new THREE.MeshStandardMaterial({
    color: 0x7ec8e3,
    roughness: 0.25,
    metalness: 0.12,
    flatShading: true
  });
  // 建立水面網格
  waterMesh = new THREE.Mesh(waterGeo, waterMat);
  // 設定水面基準高度
  waterMesh.position.y = -0.8;
  // 讓水面接收柔和陰影
  waterMesh.receiveShadow = true;
  // 將水面加入場景
  scene.add(waterMesh);

  // 取得黃黑斜條紋貼圖
  const hazardTex = createHazardTexture();
  // 建立平台頂部與底部淺色材質
  const topMat = new THREE.MeshStandardMaterial({ color: 0xf4f6f8, roughness: 0.8 });
  // 建立平台側面黃黑斜條紋材質
  const sideMat = new THREE.MeshStandardMaterial({ map: hazardTex, roughness: 0.6 });
  // 依方塊六面順序設定材質（右、左、上、下、前、後）
  const platformMaterials = [sideMat, sideMat, topMat, topMat, sideMat, sideMat];

  // 定義三塊方形平台的位置與尺寸
  const platformsData = [
    { x: -11, z: -7, w: 12, d: 12 },
    { x: 11,  z: -7, w: 12, d: 12 },
    { x: -11, z: 13, w: 12, d: 12 }
  ];

  // 逐一建立方形平台
  platformsData.forEach(p => {
    // 建立方塊幾何體
    const geo = new THREE.BoxGeometry(p.w, 1.6, p.d);
    // 建立平台網格
    const mesh = new THREE.Mesh(geo, platformMaterials);
    // 設定平台座標（半浮於水面上）
    mesh.position.set(p.x, -0.2, p.z);
    // 開啟陰影投射
    mesh.castShadow = true;
    // 開啟陰影接收
    mesh.receiveShadow = true;
    // 加入場景
    scene.add(mesh);
  });
}

// 每幀更新海面波浪頂點高度與法線
function updateWaterWaves(time) {
  // 確保水面與原始頂點資料已建立
  if (!waterMesh || !waterBasePositions) return;
  // 取得水面位置屬性
  const posAttr = waterMesh.geometry.attributes.position;
  // 取得頂點陣列
  const arr = posAttr.array;

  // 逐一更新每個頂點的 Y 波浪高度
  for (let i = 0; i < arr.length; i += 3) {
    // 讀取頂點原始 X 與 Z 座標
    const x = waterBasePositions[i];
    // 讀取原始 Z 座標
    const z = waterBasePositions[i + 2];

    // 疊加三組不同方向與頻率的海浪正弦波
    const wave1 = Math.sin(x * 0.14 + time * 1.6) * Math.cos(z * 0.12 + time * 1.2) * 0.22;
    // 次波浪
    const wave2 = Math.sin((x + z) * 0.08 - time * 1.9) * 0.14;
    // 微小湧浪
    const wave3 = Math.cos(x * 0.25 - z * 0.2 + time * 2.3) * 0.06;

    // 設定更新後的頂點高度
    arr[i + 1] = wave1 + wave2 + wave3;
  }

  // 標記頂點位置已變更
  posAttr.needsUpdate = true;
  // 重新計算頂點法線讓波浪坡面反射光影
  waterMesh.geometry.computeVertexNormals();
}

// 建立連接三塊平台的橋樑與黃色欄杆
function createBridges() {
  // 建立橋面材質
  const deckMat = new THREE.MeshStandardMaterial({ color: 0xdfe6e9, roughness: 0.7 });
  // 建立黃色欄杆材質
  const railMat = new THREE.MeshStandardMaterial({ color: 0xffcc00, roughness: 0.4 });

  // 內部輔助函式：建立單座橋樑
  function buildBridge(cx, cz, width, length, isHorizontal) {
    // 建立橋樑群組
    const bridgeGroup = new THREE.Group();
    // 建立橋面方塊幾何體
    const deckGeo = isHorizontal
      ? new THREE.BoxGeometry(length, 0.3, width)
      : new THREE.BoxGeometry(width, 0.3, length);
    // 建立橋面網格
    const deck = new THREE.Mesh(deckGeo, deckMat);
    // 對齊平台頂面高度
    deck.position.set(0, 0.55, 0);
    // 開啟陰影投射與接收
    deck.castShadow = true;
    // 接收其他物件陰影
    deck.receiveShadow = true;
    // 加入橋樑群組
    bridgeGroup.add(deck);

    // 計算兩側欄杆偏移量
    const offset = width / 2 - 0.15;
    // 分別建立左右兩側欄杆
    [-offset, offset].forEach(sideOffset => {
      // 建立頂部橫向黃色扶手幾何體
      const topRailGeo = isHorizontal
        ? new THREE.BoxGeometry(length, 0.15, 0.15)
        : new THREE.BoxGeometry(0.15, 0.15, length);
      // 建立頂部扶手網格
      const topRail = new THREE.Mesh(topRailGeo, railMat);
      // 依橋樑方向設定扶手位置
      if (isHorizontal) {
        topRail.position.set(0, 1.55, sideOffset);
      } else {
        topRail.position.set(sideOffset, 1.55, 0);
      }
      // 開啟扶手陰影
      topRail.castShadow = true;
      // 加入橋樑群組
      bridgeGroup.add(topRail);

      // 計算垂直欄杆柱數量
      const steps = Math.floor(length / 1.8);
      // 沿橋長建立垂直欄杆柱
      for (let i = 0; i <= steps; i++) {
        // 計算欄杆柱沿橋身的座標
        const posAlong = -length / 2 + (length / steps) * i;
        // 建立垂直欄杆柱方塊
        const postGeo = new THREE.BoxGeometry(0.14, 0.95, 0.14);
        // 建立欄杆柱網格
        const post = new THREE.Mesh(postGeo, railMat);
        // 設定欄杆柱位置
        if (isHorizontal) {
          post.position.set(posAlong, 1.1, sideOffset);
        } else {
          post.position.set(sideOffset, 1.1, posAlong);
        }
        // 開啟欄杆柱陰影
        post.castShadow = true;
        // 加入橋樑群組
        bridgeGroup.add(post);
      }
    });

    // 設定整座橋樑位置
    bridgeGroup.position.set(cx, 0, cz);
    // 加入場景
    scene.add(bridgeGroup);
  }

  // 連接左後與右後平台的水平橋
  buildBridge(0, -7, 3.4, 10, true);
  // 連接左後與左前平台的垂直橋
  buildBridge(-11, 3, 3.4, 8, false);
}

// 建立低多邊形樹木（圓柱樹幹 + 三顆不同大小綠色或紫色多面體球）
function createLowPolyTree(x, z, isPurple = false) {
  // 建立樹木群組
  const treeGroup = new THREE.Group();
  // 建立圓柱樹幹幾何體
  const trunkGeo = new THREE.CylinderGeometry(0.22, 0.32, 1.6, 8);
  // 建立樹幹材質
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6d4c41, flatShading: true });
  // 建立樹幹網格
  const trunk = new THREE.Mesh(trunkGeo, trunkMat);
  // 樹幹底部貼齊平台頂面
  trunk.position.y = 1.4;
  // 開啟樹幹陰影
  trunk.castShadow = true;
  // 接收陰影
  trunk.receiveShadow = true;
  // 加入樹木群組
  treeGroup.add(trunk);

  // 依 isPurple 選擇綠色系或紫色系樹冠顏色
  const c1 = isPurple ? 0x9b59b6 : 0x4caf50;
  // 第二顆多面體球顏色
  const c2 = isPurple ? 0x8e44ad : 0x66bb6a;
  // 第三顆多面體球顏色
  const c3 = isPurple ? 0xaf7ac5 : 0x81c784;

  // 定義三顆大小不同的多面體球參數
  const crownsData = [
    { r: 1.15, x: -0.25, y: 2.5,  z: 0.15,  color: c1 },
    { r: 0.85, x: 0.45,  y: 2.35, z: -0.25, color: c2 },
    { r: 0.72, x: 0.0,   y: 3.15, z: 0.05,  color: c3 }
  ];

  // 建立三顆低多邊形球體樹冠
  crownsData.forEach(c => {
    // 建立正二十面體幾何體
    const geo = new THREE.IcosahedronGeometry(c.r, 0);
    // 建立低多邊形平面著色材質
    const mat = new THREE.MeshStandardMaterial({ color: c.color, flatShading: true, roughness: 0.75 });
    // 建立樹冠網格
    const sphere = new THREE.Mesh(geo, mat);
    // 設定相對位置
    sphere.position.set(c.x, c.y, c.z);
    // 微調旋轉角度增加自然感
    sphere.rotation.set(Math.random(), Math.random(), Math.random());
    // 開啟陰影投射與接收
    sphere.castShadow = true;
    // 接收陰影
    sphere.receiveShadow = true;
    // 加入樹木群組
    treeGroup.add(sphere);
  });

  // 設定整棵樹位置並加入場景
  treeGroup.position.set(x, 0, z);
  // 加入場景
  scene.add(treeGroup);
}

// 用方塊拼出低多邊形長椅
function createBench(x, z, rotY = 0) {
  // 建立長椅群組
  const benchGroup = new THREE.Group();
  // 建立木頭椅面材質
  const woodMat = new THREE.MeshStandardMaterial({ color: 0xd9822b, flatShading: true });
  // 建立金屬椅腳材質
  const metalMat = new THREE.MeshStandardMaterial({ color: 0x34495e, flatShading: true });

  // 建立座面方塊
  const seat = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.14, 0.65), woodMat);
  // 設定座面高度
  seat.position.set(0, 1.05, 0);
  // 開啟陰影
  seat.castShadow = true;
  // 接收陰影
  seat.receiveShadow = true;
  // 加入長椅群組
  benchGroup.add(seat);

  // 建立靠背方塊
  const backrest = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.55, 0.12), woodMat);
  // 設定靠背位置
  backrest.position.set(0, 1.42, -0.28);
  // 靠背微微向後傾斜
  backrest.rotation.x = -0.15;
  // 開啟陰影
  backrest.castShadow = true;
  // 接收陰影
  backrest.receiveShadow = true;
  // 加入長椅群組
  benchGroup.add(backrest);

  // 建立左右椅腳
  [-0.75, 0.75].forEach(lx => {
    // 建立椅腳方塊
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.45, 0.55), metalMat);
    // 設定椅腳位置
    leg.position.set(lx, 0.82, 0);
    // 開啟陰影
    leg.castShadow = true;
    // 加入長椅群組
    benchGroup.add(leg);
  });

  // 設定長椅位置與轉向
  benchGroup.position.set(x, 0, z);
  // 旋轉角度
  benchGroup.rotation.y = rotY;
  // 加入場景
  scene.add(benchGroup);
}

// 用圓柱、方塊與球體拼出低多邊形路燈
function createStreetLamp(x, z) {
  // 建立路燈群組
  const lampGroup = new THREE.Group();
  // 建立燈柱金屬材質
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x2c3e50, flatShading: true });
  // 建立暖黃發光燈泡材質
  const bulbMat = new THREE.MeshStandardMaterial({
    color: 0xfff59d,
    emissive: 0xffd54f,
    emissiveIntensity: 0.8,
    flatShading: true
  });

  // 建立圓柱底座
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.3, 0.35, 8), poleMat);
  // 設定底座高度
  base.position.y = 0.77;
  // 開啟陰影
  base.castShadow = true;
  // 加入群組
  lampGroup.add(base);

  // 建立圓柱燈桿
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 3.2, 8), poleMat);
  // 設定燈桿高度
  pole.position.y = 2.35;
  // 開啟陰影
  pole.castShadow = true;
  // 加入群組
  lampGroup.add(pole);

  // 建立方塊燈帽
  const cap = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.12, 0.55), poleMat);
  // 設定燈帽高度
  cap.position.y = 4.15;
  // 開啟陰影
  cap.castShadow = true;
  // 加入群組
  lampGroup.add(cap);

  // 建立球體燈泡
  const bulb = new THREE.Mesh(new THREE.IcosahedronGeometry(0.26, 0), bulbMat);
  // 設定燈泡高度
  bulb.position.y = 3.92;
  // 加入群組
  lampGroup.add(bulb);

  // 設定路燈位置並加入場景
  lampGroup.position.set(x, 0, z);
  // 加入場景
  scene.add(lampGroup);
}

// 在三塊方形平台上擺放綠樹、紫樹、長椅與路燈
function populateProps() {
  // 1號平台配置
  createLowPolyTree(-14.5, -10.5, false);
  // 1號平台紫色樹
  createLowPolyTree(-15.0, -4.0, true);
  // 1號平台綠色樹
  createLowPolyTree(-8.0, -11.0, false);
  // 1號平台長椅
  createBench(-11.0, -10.8, 0);
  // 1號平台路燈
  createStreetLamp(-7.2, -9.2);

  // 2號平台配置
  createLowPolyTree(14.5, -10.5, true);
  // 2號平台綠色樹
  createLowPolyTree(14.8, -3.5, false);
  // 2號平台綠色樹
  createLowPolyTree(8.5, -11.0, false);
  // 2號平台紫色樹
  createLowPolyTree(12.0, -3.0, true);
  // 2號平台長椅
  createBench(14.2, -7.0, -Math.PI / 2);
  // 2號平台路燈
  createStreetLamp(7.2, -4.8);

  // 3號平台配置
  createLowPolyTree(-14.8, 16.5, false);
  // 3號平台紫色樹
  createLowPolyTree(-7.5, 16.2, true);
  // 3號平台紫色樹
  createLowPolyTree(-14.5, 10.5, true);
  // 3號平台綠色樹
  createLowPolyTree(-7.8, 10.2, false);
  // 3號平台長椅
  createBench(-11.0, 16.5, Math.PI);
  // 3號平台路燈
  createStreetLamp(-8.8, 9.2);
}

// 建立膠囊形狀網格的輔助函式（相容 Three.js r128：圓柱身 + 上下兩端球體）
function createCapsuleMesh(radius, cylinderLength, material) {
  // 建立膠囊群組
  const capGroup = new THREE.Group();
  // 建立中間圓柱幾何體
  const cylGeo = new THREE.CylinderGeometry(radius, radius, cylinderLength, 10);
  // 建立中間圓柱網格
  const cyl = new THREE.Mesh(cylGeo, material);
  // 開啟圓柱陰影投射與接收
  cyl.castShadow = true;
  // 開啟圓柱陰影接收
  cyl.receiveShadow = true;
  // 加入膠囊群組
  capGroup.add(cyl);

  // 建立上下兩端球體幾何體
  const capGeo = new THREE.SphereGeometry(radius, 10, 8);
  // 建立上方球體網格
  const topCap = new THREE.Mesh(capGeo, material);
  // 定位在圓柱頂端
  topCap.position.y = cylinderLength / 2;
  // 開啟上方球體陰影
  topCap.castShadow = true;
  // 加入膠囊群組
  capGroup.add(topCap);

  // 建立下方球體網格
  const bottomCap = new THREE.Mesh(capGeo, material);
  // 定位在圓柱底端
  bottomCap.position.y = -cylinderLength / 2;
  // 開啟下方球體陰影
  bottomCap.castShadow = true;
  // 加入膠囊群組
  capGroup.add(bottomCap);

  // 回傳膠囊群組
  return capGroup;
}

// 建立低多邊形小寵物模型（球形頭 + 膠囊身體 + 四隻小腳）
function createPetMesh(petColor = 0xf5b041) {
  // 建立寵物群組
  const petGroup = new THREE.Group();
  // 建立寵物材質
  const petMat = new THREE.MeshStandardMaterial({ color: petColor, flatShading: true });

  // 建立寵物頭部球體
  const petHead = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), petMat);
  // 設定寵物頭部位置（朝 +Z 前方）
  petHead.position.set(0, 0.28, 0.22);
  // 開啟寵物頭部陰影
  petHead.castShadow = true;
  // 加入寵物群組
  petGroup.add(petHead);

  // 建立寵物膠囊身體並水平放置
  const petBody = createCapsuleMesh(0.11, 0.26, petMat);
  // 旋轉 90 度讓膠囊沿 Z 軸前後延伸
  petBody.rotation.x = Math.PI / 2;
  // 設定寵物身體高度
  petBody.position.set(0, 0.22, 0);
  // 開啟寵物身體陰影
  petBody.castShadow = true;
  // 加入寵物群組
  petGroup.add(petBody);

  // 建立四隻小腿圓柱
  const legOffsets = [
    [-0.08, 0.1, 0.1],
    [0.08,  0.1, 0.1],
    [-0.08, 0.1, -0.1],
    [0.08,  0.1, -0.1]
  ];
  // 逐一建立四隻小腿
  legOffsets.forEach(([lx, ly, lz]) => {
    // 建立小腿圓柱
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.14, 6), petMat);
    // 設定小腿座標
    leg.position.set(lx, ly, lz);
    // 開啟小腿陰影
    leg.castShadow = true;
    // 加入寵物群組
    petGroup.add(leg);
  });

  // 回傳寵物群組
  return petGroup;
}

// 建立可自訂外觀的人物角色核心建構函式
function createCharacterRig(options = {}) {
  // 解構設定參數並給予預設值
  const {
    shirtColor = 0x3498db, // 上衣顏色
    hairColor  = 0x2c3e50, // 頭髮顏色
    hasHat     = false,    // 是否戴帽子
    hasPet     = false,    // 是否帶寵物
    petColor   = 0xf5b041  // 寵物顏色
  } = options;

  // 建立角色總群組
  const charGroup = new THREE.Group();

  // 頭身比例 1:1.5：頭高 0.44、身體高 0.66
  const headRadius = 0.22;
  // 身體總高度
  const bodyTotalHeight = headRadius * 2 * 1.5;
  // 身體膠囊半徑
  const bodyRadius = 0.16;
  // 圓柱段長度
  const bodyCylLen = Math.max(bodyTotalHeight - bodyRadius * 2, 0.1);

  // 建立皮膚、上衣、頭髮與褲子材質
  const skinMat  = new THREE.MeshStandardMaterial({ color: 0xffccaa, flatShading: true });
  // 上衣顏色材質
  const shirtMat = new THREE.MeshStandardMaterial({ color: shirtColor, flatShading: true });
  // 頭髮顏色材質
  const hairMat  = new THREE.MeshStandardMaterial({ color: hairColor, flatShading: true });
  // 褲子顏色材質
  const pantsMat = new THREE.MeshStandardMaterial({ color: 0x34495e, flatShading: true });

  // 腿部尺寸與髖關節高度設定
  const legRadius = 0.065;
  // 腿部膠囊圓柱長度
  const legCylLen = 0.34;
  // 髖關節樞紐高度
  const hipY = 1.08;

  // --- 左腳關節群組 ---
  const leftLegPivot = new THREE.Group();
  // 設定左腳關節位置
  leftLegPivot.position.set(-0.1, hipY, 0);
  // 建立左腳膠囊
  const leftLegMesh = createCapsuleMesh(legRadius, legCylLen, pantsMat);
  // 向下延伸對齊關節點
  leftLegMesh.position.y = -(legCylLen / 2 + legRadius);
  // 加入左腳關節群組
  leftLegPivot.add(leftLegMesh);
  // 加入角色總群組
  charGroup.add(leftLegPivot);

  // --- 右腳關節群組 ---
  const rightLegPivot = new THREE.Group();
  // 設定右腳關節位置
  rightLegPivot.position.set(0.1, hipY, 0);
  // 建立右腳膠囊
  const rightLegMesh = createCapsuleMesh(legRadius, legCylLen, pantsMat);
  // 向下延伸對齊關節點
  rightLegMesh.position.y = -(legCylLen / 2 + legRadius);
  // 加入右腳關節群組
  rightLegPivot.add(rightLegMesh);
  // 加入角色總群組
  charGroup.add(rightLegPivot);

  // --- 膠囊身體 ---
  const bodyMesh = createCapsuleMesh(bodyRadius, bodyCylLen, shirtMat);
  // 身體中心高度
  const bodyCenterY = hipY + bodyTotalHeight * 0.45;
  // 設定身體位置
  bodyMesh.position.set(0, bodyCenterY, 0);
  // 加入角色總群組
  charGroup.add(bodyMesh);

  // 肩關節樞紐高度與手臂尺寸
  const shoulderY = bodyCenterY + bodyTotalHeight * 0.32;
  // 手臂膠囊半徑
  const armRadius = 0.055;
  // 手臂圓柱段長度
  const armCylLen = 0.28;

  // --- 左手關節群組 ---
  const leftArmPivot = new THREE.Group();
  // 定位在身體左側肩部
  leftArmPivot.position.set(-(bodyRadius + armRadius + 0.02), shoulderY, 0);
  // 建立左手膠囊
  const leftArmMesh = createCapsuleMesh(armRadius, armCylLen, shirtMat);
  // 向下垂放
  leftArmMesh.position.y = -(armCylLen / 2 + armRadius);
  // 加入左手關節群組
  leftArmPivot.add(leftArmMesh);
  // 加入角色總群組
  charGroup.add(leftArmPivot);

  // --- 右手關節群組 ---
  const rightArmPivot = new THREE.Group();
  // 定位在身體右側肩部
  rightArmPivot.position.set(bodyRadius + armRadius + 0.02, shoulderY, 0);
  // 建立右手膠囊
  const rightArmMesh = createCapsuleMesh(armRadius, armCylLen, shirtMat);
  // 向下垂放
  rightArmMesh.position.y = -(armCylLen / 2 + armRadius);
  // 加入右手關節群組
  rightArmPivot.add(rightArmMesh);
  // 加入角色總群組
  charGroup.add(rightArmPivot);

  // --- 頭部群組（球當頭 + 頭髮 + 可切換帽子群組） ---
  const headGroup = new THREE.Group();
  // 頭部中心高度
  const headCenterY = bodyCenterY + bodyTotalHeight * 0.5 + headRadius + 0.04;
  // 設定頭部群組位置
  headGroup.position.set(0, headCenterY, 0);

  // 建立球體頭部
  const headSphere = new THREE.Mesh(new THREE.SphereGeometry(headRadius, 14, 12), skinMat);
  // 開啟頭部陰影
  headSphere.castShadow = true;
  // 接收陰影
  headSphere.receiveShadow = true;
  // 加入頭部群組
  headGroup.add(headSphere);

  // 建立頭髮半球蓋
  const hairCap = new THREE.Mesh(
    new THREE.SphereGeometry(headRadius * 1.04, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.58),
    hairMat
  );
  // 微微向後傾斜
  hairCap.rotation.x = -0.25;
  // 開啟頭髮陰影
  hairCap.castShadow = true;
  // 加入頭部群組
  headGroup.add(hairCap);

  // 建立獨立的帽子群組，方便隨時決定角色是否戴帽子
  const hatGroup = new THREE.Group();
  // 建立帽簷圓柱
  const hatBrim = new THREE.Mesh(
    new THREE.CylinderGeometry(headRadius * 1.35, headRadius * 1.35, 0.04, 14),
    hairMat
  );
  // 設定帽簷高度
  hatBrim.position.y = headRadius * 0.85;
  // 開啟帽簷陰影
  hatBrim.castShadow = true;
  // 加入帽子群組
  hatGroup.add(hatBrim);

  // 建立帽冠圓柱
  const hatCrown = new THREE.Mesh(
    new THREE.CylinderGeometry(headRadius * 0.78, headRadius * 0.85, 0.18, 14),
    hairMat
  );
  // 設定帽冠高度
  hatCrown.position.y = headRadius * 0.85 + 0.1;
  // 開啟帽冠陰影
  hatCrown.castShadow = true;
  // 加入帽子群組
  hatGroup.add(hatCrown);

  // 依 hasHat 設定決定初始是否顯示帽子
  hatGroup.visible = Boolean(hasHat);
  // 將帽子群組加入頭部群組
  headGroup.add(hatGroup);

  // 將頭部群組加入角色總群組
  charGroup.add(headGroup);

  // 若設定為帶寵物，建立寵物並跟隨在角色側後方
  let petMesh = null;
  // 判斷是否帶寵物
  if (hasPet) {
    // 建立寵物模型
    petMesh = createPetMesh(petColor);
    // 初始放在角色側後方
    petMesh.position.set(0.65, 0.6, -0.55);
    // 加入場景
    scene.add(petMesh);
  }

  // 將手腳關節群組、帽子群組、寵物與動畫相位存入 userData
  charGroup.userData = {
    leftArmPivot,
    rightArmPivot,
    leftLegPivot,
    rightLegPivot,
    hatGroup,
    hasHat: Boolean(hasHat),
    petMesh,
    phase: Math.random() * Math.PI * 2
  };

  // 回傳完整角色群組
  return charGroup;
}

// 動態設定指定索引角色是否戴帽子的函式
function setCharacterHat(travelerIndex, hasHat) {
  // 檢查索引是否有效
  const t = travelers[travelerIndex];
  // 若不存在則返回
  if (!t) return;
  // 取得角色本體（若為騎車則取 riderRig，否則取 mesh）
  const rig = t.mesh.userData.riderRig || t.mesh;
  // 更新旗標與帽子可見性
  rig.userData.hasHat = Boolean(hasHat);
  // 設定帽子顯示或隱藏
  if (rig.userData.hatGroup) {
    // 切換帽子群組可見狀態
    rig.userData.hatGroup.visible = Boolean(hasHat);
  }
}

// 建立「走路的路人」模型
function createPedestrianMesh(options) {
  // 回傳自訂角色關節群組
  return createCharacterRig(options);
}

// 建立「騎腳踏車的路人」模型
function createCyclistMesh(options = {}) {
  // 解構車架顏色與人物設定
  const { bikeColor = 0xe74c3c } = options;
  // 建立腳踏車與騎士總群組
  const group = new THREE.Group();
  // 車輪材質
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x222222, flatShading: true });
  // 車架顏色材質
  const frameMat = new THREE.MeshStandardMaterial({ color: bikeColor, flatShading: true });

  // 建立前後車輪幾何體
  const wheelGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.1, 10);
  // 旋轉車輪立起
  wheelGeo.rotateZ(Math.PI / 2);

  // 後輪
  const backWheel = new THREE.Mesh(wheelGeo, wheelMat);
  // 設定後輪位置
  backWheel.position.set(0, 0.92, -0.55);
  // 開啟陰影
  backWheel.castShadow = true;
  // 加入群組
  group.add(backWheel);

  // 前輪
  const frontWheel = new THREE.Mesh(wheelGeo, wheelMat);
  // 設定前輪位置
  frontWheel.position.set(0, 0.92, 0.55);
  // 開啟陰影
  frontWheel.castShadow = true;
  // 加入群組
  group.add(frontWheel);

  // 車架主梁
  const frame = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.14, 1.1), frameMat);
  // 設定車架位置
  frame.position.set(0, 1.15, 0);
  // 開啟陰影
  frame.castShadow = true;
  // 加入群組
  group.add(frame);

  // 車把手
  const handleBar = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.55, 6), wheelMat);
  // 旋轉車把手
  handleBar.rotation.z = Math.PI / 2;
  // 設定車把手位置
  handleBar.position.set(0, 1.52, 0.45);
  // 加入群組
  group.add(handleBar);

  // 建立自訂外觀的騎士角色 RIG
  const riderRig = createCharacterRig(options);
  // 調整騎士坐在座墊上
  riderRig.position.set(0, 0.36, -0.05);
  // 身體微微前傾
  riderRig.rotation.x = 0.22;
  // 加入群組
  group.add(riderRig);

  // 沿用騎士 RIG 的關節與帽子參考
  group.userData = {
    ...riderRig.userData,
    riderRig
  };

  // 回傳騎士總群組
  return group;
}

// 初始化多個從起點移動到終點的行人與騎腳踏車路人
function createTravelers() {
  // 定義多組起點到終點的路線與角色外觀設定
  const routes = [
    {
      name: '騎士 1',
      type: 'cyclist',
      start: new THREE.Vector3(14, 0, -7),
      end:   new THREE.Vector3(-14, 0, -7),
      speed: 4.5,
      options: {
        bikeColor:  0xe74c3c,
        shirtColor: 0x3498db,
        hairColor:  0x5d4037,
        hasHat:     true,
        hasPet:     true,
        petColor:   0xf39c12
      }
    },
    {
      name: '騎士 2',
      type: 'cyclist',
      start: new THREE.Vector3(-11, 0, 16),
      end:   new THREE.Vector3(-11, 0, -9),
      speed: 4.2,
      options: {
        bikeColor:  0xf39c12,
        shirtColor: 0x2ecc71,
        hairColor:  0x1a1a1a,
        hasHat:     false,
        hasPet:     false
      }
    },
    {
      name: '路人 1',
      type: 'walker',
      start: new THREE.Vector3(-9, 0, -6.2),
      end:   new THREE.Vector3(10, 0, -6.2),
      speed: 2.0,
      options: {
        shirtColor: 0xe84393,
        hairColor:  0x8e44ad,
        hasHat:     true,
        hasPet:     true,
        petColor:   0xbdc3c7
      }
    },
    {
      name: '路人 2',
      type: 'walker',
      start: new THREE.Vector3(-11.8, 0, -6),
      end:   new THREE.Vector3(-11.8, 0, 14),
      speed: 1.8,
      options: {
        shirtColor: 0x00cec9,
        hairColor:  0x2c3e50,
        hasHat:     false,
        hasPet:     true,
        petColor:   0xa0522d
      }
    },
    {
      name: '路人 3',
      type: 'walker',
      start: new THREE.Vector3(8.5, 0, -9.5),
      end:   new THREE.Vector3(13.5, 0, -4.5),
      speed: 1.6,
      options: {
        shirtColor: 0xfdcb6e,
        hairColor:  0xd35400,
        hasHat:     true,
        hasPet:     false
      }
    }
  ];

  // 逐一建立角色並加入場景與 travelers 陣列
  routes.forEach(r => {
    // 依類型建立模型
    const mesh = r.type === 'cyclist'
      ? createCyclistMesh(r.options)
      : createPedestrianMesh(r.options);

    // 設定初始位置於起點
    mesh.position.copy(r.start);
    // 面向終點方向
    mesh.lookAt(r.end);
    // 加入場景
    scene.add(mesh);

    // 記錄路徑與狀態
    travelers.push({
      name: r.name,
      mesh,
      type: r.type,
      start: r.start.clone(),
      end: r.end.clone(),
      speed: r.speed,
      forward: true
    });
  });
}

// 建立右上角「決定角色是否戴帽子」與鏡頭操作提示面板
function createHatControlUI() {
  // 建立懸浮控制面板容器
  const panel = document.createElement('div');
  // 設定面板固定在右上角
  panel.style.position = 'fixed';
  // 距離上方 12px
  panel.style.top = '12px';
  // 距離右側 12px
  panel.style.right = '12px';
  // 設定層級高於 3D 畫布
  panel.style.zIndex = '10';
  // 半透明深色背景
  panel.style.background = 'rgba(24, 58, 55, 0.85)';
  // 文字顏色
  panel.style.color = '#ffffff';
  // 內距與圓角
  panel.style.padding = '10px 12px';
  // 圓角邊框
  panel.style.borderRadius = '8px';
  // 字體設定
  panel.style.fontFamily = 'sans-serif';
  // 字體大小
  panel.style.fontSize = '12px';
  // 行距設定
  panel.style.lineHeight = '1.5';

  // 建立標題文字
  const title = document.createElement('div');
  // 標題內容
  title.textContent = '角色戴帽子設定';
  // 粗體與下方間距
  title.style.fontWeight = 'bold';
  // 底部間距
  title.style.marginBottom = '6px';
  // 加入面板
  panel.appendChild(title);

  // 為每位角色建立是否戴帽子的勾選框
  travelers.forEach((t, idx) => {
    // 取得角色 RIG
    const rig = t.mesh.userData.riderRig || t.mesh;
    // 建立列容器
    const row = document.createElement('label');
    // 使用 flex 排列
    row.style.display = 'flex';
    // 垂直置中
    row.style.alignItems = 'center';
    // 游標變為手型
    row.style.cursor = 'pointer';
    // 間距
    row.style.marginBottom = '4px';

    // 建立勾選框
    const checkbox = document.createElement('input');
    // 類型為 checkbox
    checkbox.type = 'checkbox';
    // 同步初始是否戴帽子的狀態
    checkbox.checked = Boolean(rig.userData.hasHat);
    // 右側留白
    checkbox.style.marginRight = '6px';

    // 監聽勾選變更事件
    checkbox.addEventListener('change', () => {
      // 呼叫函式更新該角色是否戴帽子
      setCharacterHat(idx, checkbox.checked);
    });

    // 建立角色名稱文字
    const span = document.createElement('span');
    // 顯示角色名稱
    span.textContent = t.name;

    // 組合列元素
    row.appendChild(checkbox);
    // 加入名稱
    row.appendChild(span);
    // 加入面板
    panel.appendChild(row);
  });

  // 加入簡短鏡頭操作說明
  const hint = document.createElement('div');
  // 提示文字
  hint.textContent = '拖曳：轉動鏡頭 | 右鍵/Shift拖曳或WASD：移動鏡頭 | 滾輪：縮放';
  // 較淡的提示字色與上方分隔線
  hint.style.marginTop = '6px';
  // 上方邊框
  hint.style.borderTop = '1px solid rgba(255,255,255,0.25)';
  // 上方內距
  hint.style.paddingTop = '6px';
  // 提示字體大小
  hint.style.fontSize = '11px';
  // 淺色文字
  hint.style.color = '#caf0f8';
  // 加入面板
  panel.appendChild(hint);

  // 將面板加入網頁 body
  document.body.appendChild(panel);
}

// 每幀更新所有角色的位置、手腳關節前後擺動與跟隨寵物
function updateTravelers(dt) {
  // 逐一更新每個移動角色
  travelers.forEach(t => {
    // 決定目前目標點
    const target = t.forward ? t.end : t.start;
    // 計算位移向量
    const dir = new THREE.Vector3().subVectors(target, t.mesh.position);
    // 計算剩餘距離
    const dist = dir.length();

    // 抵達目標點附近時折返並轉向
    if (dist < 0.15) {
      // 切換去程/回程方向
      t.forward = !t.forward;
      // 取得下一個目標點
      const nextTarget = t.forward ? t.end : t.start;
      // 面向下一個目標點
      t.mesh.lookAt(nextTarget);
    } else {
      // 單位化方向並依速度與時間移動
      dir.normalize();
      // 更新座標
      t.mesh.position.addScaledVector(dir, t.speed * dt);
    }

    // 更新擺動相位
    t.mesh.userData.phase += dt * t.speed * 4.5;
    // 計算手腳前後擺動角度
    const swing = Math.sin(t.mesh.userData.phase) * 0.55;

    // 取得手腳關節群組參考
    const { leftArmPivot, rightArmPivot, leftLegPivot, rightLegPivot, petMesh } = t.mesh.userData;

    // 若有手腳關節群組，讓左右手與左右腳交叉前後擺動
    if (leftArmPivot && rightArmPivot && leftLegPivot && rightLegPivot) {
      // 左手向前擺動
      leftArmPivot.rotation.x = swing;
      // 右手向後擺動
      rightArmPivot.rotation.x = -swing;
      // 左腳擺動
      leftLegPivot.rotation.x = -swing;
      // 右腳擺動
      rightLegPivot.rotation.x = swing;
    }

    // 若為騎腳踏車路人，加入輕微踩踏上下律動
    if (t.type === 'cyclist') {
      // 輕微上下律動
      t.mesh.position.y = Math.abs(Math.sin(t.mesh.userData.phase)) * 0.03;
    }

    // 若角色有帶寵物，讓寵物平穩跟隨在角色側後方並面向角色前進方向
    if (petMesh) {
      // 計算角色後方偏移向量
      const followOffset = new THREE.Vector3(0.55, 0.6, -0.65);
      // 依角色目前朝向旋轉偏移向量
      followOffset.applyQuaternion(t.mesh.quaternion);
      // 計算寵物理想跟隨位置
      const desiredPetPos = t.mesh.position.clone().add(followOffset);
      // 平滑插值移動寵物位置
      petMesh.position.lerp(desiredPetPos, Math.min(dt * 6, 1));
      // 寵物加入小跳躍律動
      petMesh.position.y = 0.6 + Math.abs(Math.sin(t.mesh.userData.phase * 1.5)) * 0.06;
      // 讓寵物面向角色移動目標
      petMesh.lookAt(target.x, petMesh.position.y, target.z);
    }
  });
}