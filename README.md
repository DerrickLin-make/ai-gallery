# AI 画廊小程序

一个基于微信小程序 + 云开发的 AI 图片创作与展示项目。  
用户可以通过提示词生成图片、发布到首页瀑布流，并在「我的」页面管理个人画廊与头像资料。

## 功能概览

- 首页瀑布流展示（支持滚动加载）
- 创建页提示词生成图片（含灵感词、负向词输入）
- 生成后一键发布到首页
- 微信登录 + 用户注册
- 个人画廊展示已发布作品
- 编辑资料：支持修改头像并上传到云存储 `avatars/` 目录
  - 头像文件名规则：`avatars/{用户ID}.jpg`

## 技术栈

- 微信小程序原生框架
- TDesign Miniprogram 组件库
- 微信云开发（云函数 + 云数据库 + 云存储）
- JavaScript / WXML / WXSS

## 目录结构

```text
.
├─miniprogram/                  # 小程序主包
│  ├─pages/
│  │  ├─home/                   # 首页
│  │  ├─create/                 # 创建页
│  │  └─profile/                # 我的页
│  ├─assets/                    # 图标与静态资源
│  ├─app.json                   # 页面与 tabBar 配置
│  └─app.ts                     # 小程序入口（云环境初始化）
├─cloudfunctions/
│  └─login/                     # 获取 openid 的云函数
├─docs/prd.md                   # 需求文档
└─prototype/                    # 原型参考页面
```

## 环境要求

- Node.js 16+
- 微信开发者工具（稳定版）
- 开通微信云开发环境

## 本地开发

1. 安装依赖：

```bash
npm install
```

2. 打开微信开发者工具，导入项目根目录。

3. 配置云环境：

- 在微信开发者工具中创建或选择云环境
- 更新 `miniprogram/app.ts` 中 `wx.cloud.init({ env: '你的云环境ID' })`
- 确认 `cloudfunctions/login` 已上传部署

4. 构建 npm（微信开发者工具菜单：工具 -> 构建 npm）。

5. 编译运行，默认页面：

- `pages/home/home`
- `pages/create/create`
- `pages/profile/profile`

## 云开发说明

### 云函数

- `login`：返回当前用户 `openid/appid/unionid`

### 云数据库

建议建立集合：

- `users`
  - `nickname`
  - `avatar`
  - `wechatId`
  - `posts`
  - `likes`
  - `collections`
  - `createdAt`
  - `updatedAt`

### 云存储

- 头像上传目录：`avatars/`
- 编辑头像时按用户 ID 覆盖上传：`avatars/{用户ID}.jpg`

## 当前实现说明

- 首页和个人画廊已支持读取本地发布缓存（`publishedWorks`）
- 发布后会更新个人作品数（本地缓存）
- 个人资料编辑会同步：
  - 本地 `userInfo`
  - 本地 `publishedWorks` 头像字段
  - 云数据库 `users`（若可用）

## 常见问题

- 登录失败 / 调用云函数失败：
  - 检查云环境 ID 是否正确
  - 检查 `login` 云函数是否已部署
- 头像上传失败：
  - 检查云存储权限
  - 检查小程序基础库是否支持 `wx.cloud.uploadFile`
- 图片不显示：
  - 检查图片域名与网络权限

## License

仅用于学习与项目开发示例，可按团队需求补充正式许可证。

