# Live2D 角色资产包

目标项目：`20260723_160331_6e291b` / Kaltsit Companion

## 当前成果

| 文件 | 用途 | 状态 |
|---|---|---|
| `source/character-turnaround-reference.png` | 用户确认的四视图设定 | 设计基准，不直接导入 Cubism |
| `source/front-master-v1.png` | AI 按四视图重建的正面全身主原画 | 已校正左右长带，拆层草稿 |
| `source/front-master-v1-transparent.png` | 连通背景抠除版 | 预览/切图底稿，不代替分层 PSD |
| `source/front-master-v1-2x.png` | 2× 无损工作画布 | 仅放大工作尺寸，不代表新增细节 |
| `source/front-master-v1-alpha-preview.jpg` | 透明边缘检查图 | 已检查角色轮廓完整 |
| `expressions/expression-sheet-v1.png` | 九宫格表情设定 | 开心、生气、害羞、委屈、惊讶、黑脸、爱心眼、闭眼笑、特殊模式 |
| `expressions/01-*.png`～`09-*.png` | 独立表情参考图 | 用于拆层和制作 `.exp3.json`，不是成品表情文件 |
| `variants/costume-prop-sheet-v1.png` | 服装/道具切换设定 | 默认、医疗工作、战斗指挥、居家休息 |
| `variants/01-*.png`～`04-*.png` | 基础服装/道具参考图 | 用于 Cubism 可见性切换层 |
| `variants/05-swimsuit.png` | 用户确认泳装正面 RGBA 参考 | 从三视图无损提取，供 PSD 拆层 |
| `variants/05-swimsuit-turnaround.png` | 用户确认泳装三视图 | 正面、侧面、背面设计基准 |
| `variants/06-cheongsam.png` | 用户确认礼服旗袍正面 RGBA 参考 | 从三视图无损提取，供 PSD 拆层 |
| `variants/06-cheongsam-turnaround.png` | 用户确认礼服旗袍三视图 | 正面、侧面、背面设计基准 |
| `spec/layer-manifest.json` | PSD 图层树与补画要求 | 已加入表情和服装/道具切换层 |
| `spec/parameter-map.json` | Cubism 参数、物理与点击区域 | 对应现有渲染器 |
| `spec/state-mapping.json` | Hermes/桌宠动作状态映射 | 已加入表情别名与动作服装映射 |
| `spec/expression-map.json` | 九种表情参数配方 | 包含参数、透明度层和重置规则 |
| `spec/variant-map.json` | 四套服装/道具切换规则 | 包含互斥组、道具层和回退规则 |

## 已确认的设计约束

- 银白短发、黄绿色眼睛、猫耳、黑白女仆装。
- 荧光黄绿色只作识别性强调色。
- 图像左侧长带末端保留绿色尖形饰件；图像右侧长带只保留金属环。
- 正面平视、双臂与身体分离、全身无遮挡、双脚完整。
- 角色形象保持二维二次元原画风格，不真人化、不 3D 化。

## 不能自动伪造的交付物

当前 PNG 不是 Live2D 模型。真正可运行模型仍必须在 Cubism Editor 中完成：

1. 按 `layer-manifest.json` 拆分并补齐遮挡区域，保存分层 PSD。
2. 导入 Cubism，生成并校正 ArtMesh、Deformer、参数和物理。
3. 制作表情与动作，导出 `.moc3`、纹理、`.model3.json`、`.physics3.json`。
4. 用应用内“模型”按钮导入；现有校验器会检查 Cubism 3/4 文件引用和路径安全。

## 首版验收标准

- 头部 `Angle X/Y/Z` 无破面、无刘海穿脸。
- 双眼独立开合，眼球可跟随，闭眼不漏眼白。
- `MouthOpenY` 与 `MouthForm` 可同时驱动，不出现口腔空洞。
- 猫耳、侧发、裙摆、两条长带分别有物理组；金属环摆幅低于长带。
- `Idle/Touch/Feed/Wave/Work/Stern/Cuddle` 至少存在可回退动作。
- 透明边缘无白边，白色服装区域未被误抠。
- 桌宠窗口缩放到 360×540 时，脸和眼睛仍清晰可辨。
