// pages/create/create.js
import Toast from 'tdesign-miniprogram/toast/index';

Page({
  data: {
    statusBarHeight: 20,
    prompt: '',
    negativePrompt: '',
    textareaAutosize: {
      minRows: 4,
    },
    shortcutTags: ['写实', '动漫', '电影感', '梦幻', '机甲'],
    isGenerating: false,
    isPublishing: false,
    generatedImage: ''
  },
  generateTimer: null,
  publishTimer: null,

  onLoad(options) {
    const sysInfo = wx.getSystemInfoSync();
    this.setData({
      statusBarHeight: sysInfo.statusBarHeight
    });
  },

  onUnload() {
    if (this.generateTimer) {
      clearTimeout(this.generateTimer);
      this.generateTimer = null;
    }
    if (this.publishTimer) {
      clearTimeout(this.publishTimer);
      this.publishTimer = null;
    }
  },

  goBack() {
    const pages = getCurrentPages();
    if (pages.length > 1) {
      wx.navigateBack();
      return;
    }
    wx.switchTab({
      url: "/pages/home/home",
    });
  },

  onPromptChange(e) {
    this.setData({ prompt: e.detail.value });
  },

  onNegativeChange(e) {
    this.setData({ negativePrompt: e.detail.value });
  },

  onInspire() {
    const inspirations = [
      '一只穿梭在未来城市的赛博朋克风格猫咪，霓虹灯光效，极致细节，8k分辨率',
      '宁静的湖畔木屋，清晨的阳光透过树叶洒落，真实光影',
      '机甲战士在废墟中屹立，电影级构图，史诗感'
    ];
    const random = inspirations[Math.floor(Math.random() * inspirations.length)];
    this.setData({ prompt: random });
  },

  addTag(e) {
    const tag = e.currentTarget.dataset.tag;
    const currentPrompt = this.data.prompt;
    const newPrompt = currentPrompt ? `${currentPrompt}, ${tag}` : tag;
    this.setData({ prompt: newPrompt });
  },

  generateImage() {
    if (!this.data.prompt.trim()) {
      Toast({
        context: this,
        selector: '#t-toast',
        message: '请输入提示词，或者点击灵感获取',
        theme: 'warning',
      });
      return;
    }

    this.setData({ 
      isGenerating: true,
      generatedImage: ''
    });

    if (this.generateTimer) {
      clearTimeout(this.generateTimer);
      this.generateTimer = null;
    }

    // Mock API generation delay (simulating 2-3s instead of 10s for better prototyping UX)
    this.generateTimer = setTimeout(() => {
      this.generateTimer = null;
      this.setData({
        isGenerating: false,
        generatedImage: 'https://images.unsplash.com/photo-1620641788421-7a1c342ea42e' // Using a sample image
      });
    }, 2500);
  },

  publishImage() {
    if (this.data.isPublishing) return;

    if (!this.data.generatedImage) {
      Toast({
        context: this,
        selector: '#t-toast',
        message: '请先生成图片再发布',
        theme: 'warning',
      });
      return;
    }

    const userInfo = wx.getStorageSync('userInfo') || {};
    const ownerId = userInfo._openid || userInfo.wechatId || 'guest';
    const publishItem = {
      id: `pub_${Date.now()}_${Math.floor(Math.random() * 10000)}`,
      imageSrc: this.data.generatedImage,
      desc: (this.data.prompt || '').trim() || 'AI 作品',
      avatar: userInfo.avatar || 'https://i.pravatar.cc/100?img=8',
      username: userInfo.nickname || '匿名用户',
      ownerId,
      height: 360,
      createdAt: Date.now(),
    };

    const publishedWorks = wx.getStorageSync('publishedWorks') || [];
    wx.setStorageSync('publishedWorks', [publishItem, ...publishedWorks]);

    if (ownerId !== 'guest') {
      const mergedUserInfo = {
        ...userInfo,
        posts: (Number(userInfo.posts) || 0) + 1,
      };
      wx.setStorageSync('userInfo', mergedUserInfo);
    }

    this.setData({ isPublishing: true });
    Toast({
      context: this,
      selector: '#t-toast',
      message: '发布成功',
      theme: 'success',
    });
    
    if (this.publishTimer) {
      clearTimeout(this.publishTimer);
      this.publishTimer = null;
    }

    this.publishTimer = setTimeout(() => {
      this.publishTimer = null;
      this.setData({ isPublishing: false });
      wx.switchTab({
        url: "/pages/home/home",
      });
    }, 1500);
  }
});
