// pages/home/home.js
Page({
  data: {
    statusBarHeight: 20,
    leftList: [],
    rightList: [],
    isLoading: false,
    noMore: false,
    page: 1,
    mockData: [
      {
        id: 1,
        imageSrc: "https://images.unsplash.com/photo-1620641788421-7a1c342ea42e",
        desc: "赛博朋克风格的未来城市，霓虹灯闪烁的车道",
        avatar: "https://i.pravatar.cc/100?img=1",
        username: "科幻迷",
        height: 400,
      },
      {
        id: 2,
        imageSrc: "https://images.unsplash.com/photo-1518791841217-8f162f1e1131",
        desc: "复古相机",
        avatar: "https://i.pravatar.cc/100?img=2",
        username: "摄影一哥",
        height: 300,
      },
      {
        id: 3,
        imageSrc: "https://images.unsplash.com/photo-1574169208507-84376144848b",
        desc: "雪山下的宁静湖泊，风景如画的自然奇观",
        avatar: "https://i.pravatar.cc/100?img=3",
        username: "旅行家",
        height: 450,
      },
      {
        id: 4,
        imageSrc: "https://images.unsplash.com/photo-1543852786-1cf6624b9987",
        desc: "可爱的卡通小猫",
        avatar: "https://i.pravatar.cc/100?img=4",
        username: "画师喵喵",
        height: 300,
      },
      {
        id: 5,
        imageSrc: "https://images.unsplash.com/photo-1682687220063-4742bd7fd538",
        desc: "太空人",
        avatar: "https://i.pravatar.cc/100?img=5",
        username: "星图探索",
        height: 350,
      },
      {
        id: 6,
        imageSrc: "https://images.unsplash.com/photo-1682687982185-531d09ec56fc",
        desc: "极简风格的书桌角",
        avatar: "https://i.pravatar.cc/100?img=6",
        username: "设计小工",
        height: 400,
      },
    ],
  },
  loadTimer: null,
  mockDataLoaded: false,

  onLoad(options) {
    const sysInfo = wx.getSystemInfoSync();
    this.setData({
      statusBarHeight: sysInfo.statusBarHeight,
    });
  },

  onShow() {
    this.initFeed();
  },

  initFeed() {
    if (this.loadTimer) {
      clearTimeout(this.loadTimer);
      this.loadTimer = null;
    }

    const publishedWorks = wx.getStorageSync("publishedWorks") || [];
    let leftList = [];
    let rightList = [];
    let leftHeight = 0;
    let rightHeight = 0;

    publishedWorks.forEach((item) => {
      const normalized = {
        ...item,
        height: item.height || 360,
      };
      if (leftHeight <= rightHeight) {
        leftList.push(normalized);
        leftHeight += normalized.height;
      } else {
        rightList.push(normalized);
        rightHeight += normalized.height;
      }
    });

    this.setData({
      leftList,
      rightList,
      leftHeight,
      rightHeight,
      isLoading: false,
      noMore: this.mockDataLoaded,
      page: 1,
    });

    if (!this.mockDataLoaded) {
      this.loadData();
    }
  },

  loadData() {
    if (this.data.isLoading || this.data.noMore) return;

    this.setData({ isLoading: true });

    // Mock API call delay
    this.loadTimer = setTimeout(() => {
      this.loadTimer = null;
      if (this.data.page >= 3) {
        this.mockDataLoaded = true;
        this.setData({ isLoading: false, noMore: true });
        return;
      }

      // Append mock data
      const newData = this.data.mockData.map((item) => ({
        ...item,
        id: item.id + this.data.page * 10,
      }));

      let left = [...this.data.leftList];
      let right = [...this.data.rightList];
      let leftHeight = this.data.leftHeight || 0;
      let rightHeight = this.data.rightHeight || 0;

      newData.forEach((item) => {
        if (leftHeight <= rightHeight) {
          left.push(item);
          leftHeight += item.height;
        } else {
          right.push(item);
          rightHeight += item.height;
        }
      });

      this.setData({
        leftList: left,
        rightList: right,
        leftHeight,
        rightHeight,
        page: this.data.page + 1,
        isLoading: false,
      });
    }, 1000);
  },

  onUnload() {
    if (this.loadTimer) {
      clearTimeout(this.loadTimer);
      this.loadTimer = null;
    }
  },

  onLoadMore() {
    this.loadData();
  },

  onFabClick() {
    wx.navigateTo({
      url: "/pages/create/create",
    });
  },
});
