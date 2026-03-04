// pages/create/create.js
import Toast from 'tdesign-miniprogram/toast/index';

const POLL_INTERVAL_MS = 2000;
const MAX_POLL_COUNT = 45; // 2s * 45 = 90s max

Page({
  data: {
    statusBarHeight: 20,
    prompt: '',
    negativePrompt: '',
    promptAutosize: {
      minHeight: '320rpx',
      maxHeight: '760rpx',
    },
    negativeAutosize: {
      minHeight: '180rpx',
      maxHeight: '420rpx',
    },
    shortcutTags: ['\u5199\u5b9e', '\u52a8\u6f2b', '\u7535\u5f71\u611f', '\u68a6\u5e7b', '\u673a\u7532'],
    isGenerating: false,
    isPublishing: false,
    generatedImage: '',
    generateStatus: '', // '', 'submitting', 'PENDING', 'RUNNING', 'SUCCEEDED', 'failed'
    waitSeconds: 0,
  },

  pollTimer: null,
  pollCount: 0,
  currentTaskId: null,
  publishTimer: null,

  onLoad() {
    const sysInfo = wx.getSystemInfoSync();
    this.setData({
      statusBarHeight: sysInfo.statusBarHeight,
    });
  },

  onUnload() {
    this.stopPolling();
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
    wx.switchTab({ url: '/pages/home/home' });
  },

  onPromptChange(e) {
    this.setData({ prompt: e.detail.value });
  },

  onNegativeChange(e) {
    this.setData({ negativePrompt: e.detail.value });
  },

  onInspire() {
    const inspirations = [
      '\u4e00\u53ea\u7a7f\u68ad\u5728\u672a\u6765\u57ce\u5e02\u7684\u8d5b\u535a\u670b\u514b\u98ce\u683c\u732b\u54aa\uff0c\u9713\u8679\u706f\u5149\u6548\uff0c\u6781\u81f4\u7ec6\u8282\uff0c8k\u5206\u8fa8\u7387',
      '\u5b81\u9759\u7684\u6e56\u7554\u6728\u5c4b\uff0c\u6e05\u6668\u7684\u9633\u5149\u900f\u8fc7\u6811\u53f6\u6d12\u843d\uff0c\u771f\u5b9e\u5149\u5f71',
      '\u673a\u7532\u6218\u58eb\u5728\u5e9f\u58a9\u4e2d\u5c79\u7acb\uff0c\u7535\u5f71\u7ea7\u6784\u56fe\uff0c\u53f2\u8bd7\u611f',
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
    if (this.data.isGenerating) return;

    if (!this.data.prompt.trim()) {
      Toast({
        context: this,
        selector: '#t-toast',
        message: '\u8bf7\u8f93\u5165\u63d0\u793a\u8bcd\uff0c\u6216\u8005\u70b9\u51fb\u7075\u611f\u83b7\u53d6',
        theme: 'warning',
      });
      return;
    }

    this.stopPolling();
    this.setData({
      isGenerating: true,
      generatedImage: '',
      generateStatus: 'submitting',
      waitSeconds: 0,
    });

    if (!wx.cloud || typeof wx.cloud.callFunction !== 'function') {
      this.onGenerateFail('\u5f53\u524d\u73af\u5883\u4e0d\u652f\u6301\u4e91\u51fd\u6570\uff0c\u8bf7\u68c0\u67e5\u57fa\u7840\u5e93\u548c\u4e91\u5f00\u53d1\u914d\u7f6e');
      return;
    }

    wx.cloud.callFunction({
      name: 'imageGen',
      data: {
        action: 'submit',
        prompt: this.data.prompt.trim(),
        negativePrompt: this.data.negativePrompt.trim(),
        size: '768*768',
      },
      success: (res) => {
        const result = res.result;
        if (result && result.success && result.taskId) {
          this.currentTaskId = result.taskId;
          this.pollCount = 0;
          this.setData({ generateStatus: (result.taskStatus || 'PENDING').toUpperCase() });
          this.startPolling();
        } else {
          this.onGenerateFail(result ? result.error : '\u63d0\u4ea4\u5931\u8d25');
        }
      },
      fail: (err) => {
        console.error('submit fail:', err);
        this.onGenerateFail('\u8c03\u7528\u4e91\u51fd\u6570\u5931\u8d25\uff0c\u8bf7\u68c0\u67e5\u7f51\u7edc\u6216\u4e91\u5f00\u53d1\u914d\u7f6e');
      },
    });
  },

  startPolling() {
    this.clearPollTimer();
    this.setData({ waitSeconds: 0 });
    this.pollTimer = setTimeout(() => {
      this.pollTask();
    }, POLL_INTERVAL_MS);
  },

  clearPollTimer() {
    if (this.pollTimer) {
      clearTimeout(this.pollTimer);
      this.pollTimer = null;
    }
  },

  stopPolling() {
    this.clearPollTimer();
    this.currentTaskId = null;
    this.pollCount = 0;
  },

  pollTask() {
    if (!this.currentTaskId) return;

    this.pollCount += 1;
    if (this.pollCount > MAX_POLL_COUNT) {
      this.onGenerateFail('\u751f\u6210\u8d85\u65f6\uff0c\u8bf7\u7a0d\u540e\u91cd\u8bd5');
      return;
    }
    this.setData({
      waitSeconds: Math.floor((this.pollCount * POLL_INTERVAL_MS) / 1000),
    });

    wx.cloud.callFunction({
      name: 'imageGen',
      data: {
        action: 'poll',
        taskId: this.currentTaskId,
      },
      success: (res) => {
        const result = res.result;
        if (!result) {
          this.onGenerateFail('\u67e5\u8be2\u7ed3\u679c\u4e3a\u7a7a');
          return;
        }

        const status = (result.taskStatus || '').toUpperCase();
        this.setData({ generateStatus: status || 'unknown' });

        if (result.success === false && status !== 'PENDING' && status !== 'RUNNING') {
          this.onGenerateFail(result.error || '\u67e5\u8be2\u4efb\u52a1\u5931\u8d25');
          return;
        }

        if (status === 'SUCCEEDED') {
          const images = result.images || [];
          if (images.length > 0) {
            this.stopPolling();
            this.setData({
              isGenerating: false,
              generatedImage: images[0],
              generateStatus: 'succeeded',
              waitSeconds: 0,
            });
          } else {
            this.onGenerateFail('\u751f\u6210\u6210\u529f\u4f46\u672a\u8fd4\u56de\u56fe\u7247');
          }
        } else if (status === 'FAILED') {
          this.onGenerateFail(result.error || '\u56fe\u7247\u751f\u6210\u5931\u8d25');
        } else {
          // PENDING or RUNNING: continue polling.
          this.pollTimer = setTimeout(() => {
            this.pollTask();
          }, POLL_INTERVAL_MS);
        }
      },
      fail: (err) => {
        console.error('poll fail:', err);
        // Network error during polling: retry until timeout limit.
        this.pollTimer = setTimeout(() => {
          this.pollTask();
        }, POLL_INTERVAL_MS);
      },
    });
  },

  onGenerateFail(errorMsg) {
    this.stopPolling();
    this.setData({
      isGenerating: false,
      generateStatus: 'failed',
      waitSeconds: 0,
    });
    Toast({
      context: this,
      selector: '#t-toast',
      message: errorMsg || '\u751f\u6210\u5931\u8d25',
      theme: 'error',
      direction: 'column',
    });
  },

  appendPublishedWork(publishResult, currentUserInfo) {
    const works = wx.getStorageSync('publishedWorks') || [];
    const ownerId = publishResult.ownerOpenid || currentUserInfo._openid || currentUserInfo._id || currentUserInfo.wechatId || '';
    const imageSrc = publishResult.fileID || this.data.generatedImage;
    if (!ownerId || !imageSrc) return;

    const duplicated = works.some((item) => {
      if (publishResult.docId && item._id === publishResult.docId) return true;
      return item.ownerId === ownerId && (item.imageUrl || item.imageSrc) === imageSrc;
    });
    if (duplicated) return;

    const nextWork = {
      id: publishResult.docId || `local_${Date.now()}`,
      _id: publishResult.docId || '',
      ownerId,
      imageSrc,
      imageUrl: imageSrc,
      desc: this.data.prompt.trim(),
      prompt: this.data.prompt.trim(),
      avatar: currentUserInfo.avatar || '',
      username: currentUserInfo.nickname || '\u533f\u540d\u7528\u6237',
      height: 360,
      createdAt: Date.now(),
    };

    wx.setStorageSync('publishedWorks', [nextWork, ...works]);
  },

  publishImage() {
    if (this.data.isPublishing) return;

    if (!this.data.generatedImage) {
      Toast({
        context: this,
        selector: '#t-toast',
        message: '\u8bf7\u5148\u751f\u6210\u56fe\u7247\u518d\u53d1\u5e03',
        theme: 'warning',
      });
      return;
    }

    const userInfo = wx.getStorageSync('userInfo') || {};
    if (!userInfo._openid) {
      Toast({
        context: this,
        selector: '#t-toast',
        message: '\u8bf7\u5148\u767b\u5f55\u540e\u518d\u53d1\u5e03',
        theme: 'warning',
      });
      return;
    }

    this.setData({ isPublishing: true });

    wx.cloud.callFunction({
      name: 'imageGen',
      data: {
        action: 'publish',
        imageUrl: this.data.generatedImage,
        prompt: this.data.prompt.trim(),
        negativePrompt: this.data.negativePrompt.trim(),
      },
      success: (res) => {
        const result = res.result;
        if (result && result.success) {
          const ownerOpenid = result.ownerOpenid || userInfo._openid;
          const updatedUserInfo = {
            ...userInfo,
            _openid: ownerOpenid,
            posts: (Number(userInfo.posts) || 0) + 1,
          };
          wx.setStorageSync('userInfo', updatedUserInfo);
          this.appendPublishedWork(result, updatedUserInfo);

          Toast({
            context: this,
            selector: '#t-toast',
            message: '\u53d1\u5e03\u6210\u529f',
            theme: 'success',
          });

          this.publishTimer = setTimeout(() => {
            this.publishTimer = null;
            this.setData({ isPublishing: false });
            wx.switchTab({ url: '/pages/home/home' });
          }, 1500);
        } else {
          this.setData({ isPublishing: false });
          Toast({
            context: this,
            selector: '#t-toast',
            message: (result && result.error) || '\u53d1\u5e03\u5931\u8d25',
            theme: 'error',
          });
        }
      },
      fail: (err) => {
        console.error('publish fail:', err);
        this.setData({ isPublishing: false });
        Toast({
          context: this,
          selector: '#t-toast',
          message: '\u53d1\u5e03\u5931\u8d25\uff0c\u8bf7\u68c0\u67e5\u7f51\u7edc',
          theme: 'error',
        });
      },
    });
  },
});
