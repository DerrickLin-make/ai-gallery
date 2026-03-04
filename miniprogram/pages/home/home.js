// pages/home/home.js
const PAGE_SIZE = 20;
const DEFAULT_AVATAR = 'https://mmbiz.qpic.cn/mmbiz/icTdbqWNOwNRna42FI242Lcia07jQodd2FJGIYQfG0LAJGFxM4FbnQP6yfMxBgJ0F3YRqJCJ1aPAK2dQagdusBZg/0';

Page({
  data: {
    statusBarHeight: 20,
    leftList: [],
    rightList: [],
    leftHeight: 0,
    rightHeight: 0,
    isLoading: false,
    noMore: false,
    page: 0,
    isEmpty: false,
    showDetail: false,
    detailItem: {},
    detailLiked: false,
    detailLikeCount: 0,
    isLiking: false,
    detailCollected: false,
    detailCollectCount: 0,
    isCollecting: false,
  },

  db: null,
  loadedKeys: null,
  cardLikePendingIds: null,

  onLoad() {
    const sysInfo = wx.getSystemInfoSync();
    this.setData({
      statusBarHeight: sysInfo.statusBarHeight,
    });
    this.cardLikePendingIds = new Set();

    if (wx.cloud && typeof wx.cloud.database === 'function') {
      this.db = wx.cloud.database();
    }
  },

  onShow() {
    this.initFeed();
  },

  initFeed() {
    this.loadedKeys = new Set();
    this.cardLikePendingIds = new Set();
    this.setData({
      leftList: [],
      rightList: [],
      leftHeight: 0,
      rightHeight: 0,
      isLoading: false,
      noMore: false,
      page: 0,
      isEmpty: false,
    });
    this.loadData(true);
  },

  normalizeCloudItem(item, index) {
    const imageSrc = item.imageUrl || item.imageSrc || '';
    if (!imageSrc) return null;

    return {
      id: item._id || `img_${Date.now()}_${index}`,
      imageSrc,
      desc: (item.prompt || item.desc || 'AI作品').trim(),
      avatar: item.avatar || DEFAULT_AVATAR,
      username: item.nickname || item.username || '匿名用户',
      height: Number(item.height) || 360,
      likeCount: Number(item.likeCount) || 0,
      collectCount: Number(item.collectCount) || 0,
      cardLiked: Boolean(item.cardLiked),
      createdAt: item.createdAt || null,
    };
  },

  appendWaterfall(items) {
    let leftList = [...this.data.leftList];
    let rightList = [...this.data.rightList];
    let leftHeight = this.data.leftHeight || 0;
    let rightHeight = this.data.rightHeight || 0;

    items.forEach((item) => {
      if (leftHeight <= rightHeight) {
        leftList.push(item);
        leftHeight += item.height;
      } else {
        rightList.push(item);
        rightHeight += item.height;
      }
    });

    this.setData({
      leftList,
      rightList,
      leftHeight,
      rightHeight,
      isEmpty: leftList.length + rightList.length === 0,
    });
  },

  getLocalFallbackItems() {
    const works = wx.getStorageSync('publishedWorks') || [];
    const sorted = [...works].sort((a, b) => {
      const at = new Date(a.createdAt || 0).getTime() || 0;
      const bt = new Date(b.createdAt || 0).getTime() || 0;
      return bt - at;
    });

    return sorted
      .map((item, index) => this.normalizeCloudItem(item, index))
      .filter((item) => !!item);
  },

  loadData(reset = false) {
    if (this.data.isLoading) return;
    if (!reset && this.data.noMore) return;

    const page = reset ? 0 : this.data.page;

    if (!this.db) {
      const localItems = this.getLocalFallbackItems();
      this.appendWaterfall(localItems);
      this.setData({
        page: localItems.length > 0 ? 1 : 0,
        noMore: true,
        isLoading: false,
      });
      return;
    }

    this.setData({ isLoading: true });

    this.db.collection('images')
      .orderBy('createdAt', 'desc')
      .skip(page * PAGE_SIZE)
      .limit(PAGE_SIZE)
      .get()
      .then((res) => {
        const rawList = res.data || [];
        const mapped = rawList
          .map((item, index) => this.normalizeCloudItem(item, index))
          .filter((item) => !!item)
          .filter((item) => {
            const key = item.id || item.imageSrc;
            if (!key) return false;
            if (this.loadedKeys.has(key)) return false;
            this.loadedKeys.add(key);
            return true;
          });

        if (reset) {
          this.setData({
            leftList: [],
            rightList: [],
            leftHeight: 0,
            rightHeight: 0,
          });
        }

        this.appendWaterfall(mapped);
        this.syncCardLikeStatus(mapped.map((item) => item.id).filter((id) => !!id));

        this.setData({
          page: page + 1,
          noMore: rawList.length < PAGE_SIZE,
          isLoading: false,
        });
      })
      .catch((err) => {
        console.error('load home feed failed:', err);

        if (reset) {
          const localItems = this.getLocalFallbackItems();
          this.appendWaterfall(localItems);
          this.setData({
            page: localItems.length > 0 ? 1 : 0,
            noMore: true,
            isLoading: false,
          });
          return;
        }

        this.setData({ isLoading: false });
      });
  },

  syncCardLikeStatus(imageIds = []) {
    if (!this.db || !imageIds.length) return;
    const userInfo = wx.getStorageSync('userInfo') || {};
    if (!userInfo._openid) return;

    const uniqueIds = [...new Set(imageIds.map((id) => String(id)).filter((id) => !!id))];
    if (!uniqueIds.length) return;

    const _ = this.db.command;
    const ownerWhere = { imageId: _.in(uniqueIds), ownerOpenid: userInfo._openid };
    const legacyWhere = { imageId: _.in(uniqueIds), _openid: userInfo._openid };

    Promise.all([
      this.db.collection('likes').where(ownerWhere).field({ imageId: true }).get(),
      this.db.collection('likes').where(legacyWhere).field({ imageId: true }).get(),
    ])
      .then(([ownerRes, legacyRes]) => {
        const likedIdSet = new Set();
        [...(ownerRes.data || []), ...(legacyRes.data || [])].forEach((it) => {
          if (it && it.imageId) likedIdSet.add(String(it.imageId));
        });

        const patchLiked = (item) => {
          const itemId = String(item.id || '');
          if (!itemId || uniqueIds.indexOf(itemId) === -1) return item;
          return { ...item, cardLiked: likedIdSet.has(itemId) };
        };

        const leftList = this.data.leftList.map(patchLiked);
        const rightList = this.data.rightList.map(patchLiked);

        this.setData({
          leftList,
          rightList,
        });
      })
      .catch(() => {});
  },

  onLoadMore() {
    this.loadData(false);
  },

  findCardById(cardId) {
    if (!cardId) return null;
    return [...this.data.leftList, ...this.data.rightList]
      .find((card) => String(card.id) === String(cardId)) || null;
  },

  onCardTap(e) {
    const cardId = e && e.currentTarget && e.currentTarget.dataset ? e.currentTarget.dataset.id : '';
    const item = this.findCardById(cardId);
    if (!item) return;
    this.setData({
      detailItem: item,
      showDetail: true,
      detailLiked: !!item.cardLiked,
      detailLikeCount: item.likeCount || 0,
      detailCollected: false,
      detailCollectCount: item.collectCount || 0,
    });
    this.checkLikeStatus(item.id);
    this.checkCollectStatus(item.id);
  },

  onCardLikeTap(e) {
    const imageId = e && e.currentTarget && e.currentTarget.dataset ? e.currentTarget.dataset.id : '';
    if (!imageId || !this.db) return;
    if (this.cardLikePendingIds && this.cardLikePendingIds.has(String(imageId))) return;

    const userInfo = wx.getStorageSync('userInfo') || {};
    if (!userInfo._openid) {
      wx.showToast({ title: '\u8bf7\u5148\u767b\u5f55', icon: 'none' });
      return;
    }

    const card = this.findCardById(imageId);
    if (!card) return;

    const prevLiked = !!card.cardLiked;
    const prevCount = Number(card.likeCount) || 0;
    const optimisticLiked = !prevLiked;
    const optimisticCount = Math.max(0, prevCount + (optimisticLiked ? 1 : -1));

    this.cardLikePendingIds.add(String(imageId));
    this.updateImageCounterLocal(imageId, {
      cardLiked: optimisticLiked,
      likeCount: optimisticCount,
    });

    wx.cloud.callFunction({
      name: 'imageGen',
      data: { action: 'like', imageId },
      success: (res) => {
        const result = res.result;
        if (result && result.success) {
          const liked = !!result.liked;
          const nextCount = typeof result.count === 'number'
            ? result.count
            : Math.max(0, prevCount + (liked ? 1 : -1));
          this.updateImageCounterLocal(imageId, {
            cardLiked: liked,
            likeCount: nextCount,
          });
          if (String(this.data.detailItem.id) === String(imageId)) {
            this.setData({
              detailLiked: liked,
              detailLikeCount: nextCount,
            });
          }
          return;
        }
        this.updateImageCounterLocal(imageId, {
          cardLiked: prevLiked,
          likeCount: prevCount,
        });
      },
      fail: () => {
        this.updateImageCounterLocal(imageId, {
          cardLiked: prevLiked,
          likeCount: prevCount,
        });
      },
      complete: () => {
        this.cardLikePendingIds.delete(String(imageId));
      },
    });
  },

  checkLikeStatus(imageId) {
    if (!this.db || !imageId) return;
    const userInfo = wx.getStorageSync('userInfo') || {};
    if (!userInfo._openid) return;

    this.db.collection('likes')
      .where({ imageId, ownerOpenid: userInfo._openid })
      .limit(1)
      .get()
      .then((res) => {
        if (res.data && res.data.length > 0) {
          this.setData({ detailLiked: true });
          this.updateImageCounterLocal(imageId, { cardLiked: true });
          return;
        }
        return this.db.collection('likes')
          .where({ imageId, _openid: userInfo._openid })
          .limit(1)
          .get()
          .then((legacyRes) => {
            const liked = legacyRes.data && legacyRes.data.length > 0;
            this.setData({ detailLiked: liked });
            this.updateImageCounterLocal(imageId, { cardLiked: liked });
          });
      })
      .catch(() => {});
  },

  onLikeTap() {
    if (this.data.isLiking) return;
    const imageId = this.data.detailItem.id;
    if (!imageId) return;

    const userInfo = wx.getStorageSync('userInfo') || {};
    if (!userInfo._openid) {
      wx.showToast({ title: '\u8bf7\u5148\u767b\u5f55', icon: 'none' });
      return;
    }

    const prevLiked = this.data.detailLiked;
    const prevCount = Number(this.data.detailLikeCount) || 0;
    const optimisticLiked = !prevLiked;
    const optimisticCount = Math.max(0, prevCount + (optimisticLiked ? 1 : -1));
    this.setData({
      detailLiked: optimisticLiked,
      detailLikeCount: optimisticCount,
      isLiking: true,
    });
    this.updateImageCounterLocal(imageId, {
      cardLiked: optimisticLiked,
      likeCount: optimisticCount,
    });

    wx.cloud.callFunction({
      name: 'imageGen',
      data: { action: 'like', imageId },
      success: (res) => {
        const result = res.result;
        if (result && result.success) {
          const liked = result.liked;
          const nextCount = typeof result.count === 'number'
            ? result.count
            : Math.max(0, prevCount + (liked ? 1 : -1));
          this.setData({
            detailLiked: liked,
            detailLikeCount: nextCount,
          });
          this.updateImageCounterLocal(imageId, {
            cardLiked: liked,
            likeCount: nextCount,
          });
          return;
        }
        this.setData({
          detailLiked: prevLiked,
          detailLikeCount: prevCount,
        });
        this.updateImageCounterLocal(imageId, {
          cardLiked: prevLiked,
          likeCount: prevCount,
        });
      },
      fail: () => {
        this.setData({
          detailLiked: prevLiked,
          detailLikeCount: prevCount,
        });
        this.updateImageCounterLocal(imageId, {
          cardLiked: prevLiked,
          likeCount: prevCount,
        });
      },
      complete: () => {
        this.setData({ isLiking: false });
      },
    });
  },

  checkCollectStatus(imageId) {
    if (!this.db || !imageId) return;
    const userInfo = wx.getStorageSync('userInfo') || {};
    if (!userInfo._openid) return;

    this.db.collection('collects')
      .where({ imageId, ownerOpenid: userInfo._openid })
      .limit(1)
      .get()
      .then((res) => {
        if (res.data && res.data.length > 0) {
          this.setData({ detailCollected: true });
          return;
        }
        return this.db.collection('collects')
          .where({ imageId, _openid: userInfo._openid })
          .limit(1)
          .get()
          .then((legacyRes) => {
            this.setData({ detailCollected: legacyRes.data && legacyRes.data.length > 0 });
          });
      })
      .catch(() => {});
  },

  onCollectTap() {
    if (this.data.isCollecting) return;
    const imageId = this.data.detailItem.id;
    if (!imageId) return;

    const userInfo = wx.getStorageSync('userInfo') || {};
    if (!userInfo._openid) {
      wx.showToast({ title: '\u8bf7\u5148\u767b\u5f55', icon: 'none' });
      return;
    }

    const prevCollected = this.data.detailCollected;
    const prevCount = Number(this.data.detailCollectCount) || 0;
    const optimisticCollected = !prevCollected;
    const optimisticCount = Math.max(0, prevCount + (optimisticCollected ? 1 : -1));
    this.setData({
      detailCollected: optimisticCollected,
      detailCollectCount: optimisticCount,
      isCollecting: true,
    });
    this.updateImageCounterLocal(imageId, { collectCount: optimisticCount });

    wx.cloud.callFunction({
      name: 'imageGen',
      data: { action: 'collect', imageId },
      success: (res) => {
        const result = res.result;
        if (result && result.success) {
          const collected = result.collected;
          const nextCount = typeof result.count === 'number'
            ? result.count
            : Math.max(0, prevCount + (collected ? 1 : -1));
          this.setData({
            detailCollected: collected,
            detailCollectCount: nextCount,
          });
          this.updateImageCounterLocal(imageId, { collectCount: nextCount });
          return;
        }
        this.setData({
          detailCollected: prevCollected,
          detailCollectCount: prevCount,
        });
        this.updateImageCounterLocal(imageId, { collectCount: prevCount });
      },
      fail: () => {
        this.setData({
          detailCollected: prevCollected,
          detailCollectCount: prevCount,
        });
        this.updateImageCounterLocal(imageId, { collectCount: prevCount });
      },
      complete: () => {
        this.setData({ isCollecting: false });
      },
    });
  },

  onPopupVisibleChange(e) {
    const visible = e && e.detail ? e.detail.visible : false;
    if (!visible && this.data.showDetail) {
      this.setData({ showDetail: false });
    }
  },

  onPopupClose() {
    this.setData({ showDetail: false });
  },

  updateImageCounterLocal(imageId, patch = {}) {
    if (!imageId) return;

    const applyPatch = (item) => {
      if (String(item.id) !== String(imageId)) return item;
      return { ...item, ...patch };
    };

    const leftList = this.data.leftList.map(applyPatch);
    const rightList = this.data.rightList.map(applyPatch);
    const detailItem = String(this.data.detailItem.id) === String(imageId)
      ? { ...this.data.detailItem, ...patch }
      : this.data.detailItem;

    this.setData({
      leftList,
      rightList,
      detailItem,
    });
  },

  onFabClick() {
    wx.navigateTo({
      url: '/pages/create/create',
    });
  },
});
