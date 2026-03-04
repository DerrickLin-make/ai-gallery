// 濞存粍鍨甸崵閬嶅极? imageGen
// action: "submit" | "poll" | "publish" | "like" | "collect" | "cleanupInteractions"
const cloud = require('wx-server-sdk')
const axios = require('axios')

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })

const API_KEY = process.env.DASHSCOPE_API_KEY || ''
const BASE_URL = 'https://dashscope.aliyuncs.com'
const SUBMIT_URL = `${BASE_URL}/api/v1/services/aigc/image-generation/generation`

function formatError(err) {
  if (!err) return '\u672a\u77e5\u9519\u8bef'
  if (err.response && err.response.data) {
    const data = err.response.data
    return data.message || data.code || err.message || '\u63a5\u53e3\u8c03\u7528\u5931\u8d25'
  }
  return err.message || '\u63a5\u53e3\u8c03\u7528\u5931\u8d25'
}

exports.main = async (event) => {
  const { action } = event

  try {
    if (action === 'submit') {
      if (!API_KEY) {
        return { success: false, error: 'DASHSCOPE_API_KEY \u672a\u914d\u7f6e' }
      }
      return await handleSubmit(event)
    } else if (action === 'poll') {
      if (!API_KEY) {
        return { success: false, error: 'DASHSCOPE_API_KEY \u672a\u914d\u7f6e' }
      }
      return await handlePoll(event)
    } else if (action === 'publish') {
      return await handlePublish(event)
    } else if (action === 'like') {
      return await handleLike(event)
    } else if (action === 'collect') {
      return await handleCollect(event)
    } else if (action === 'cleanupInteractions') {
      return await handleCleanupInteractions(event)
    } else {
      return { success: false, error: `\u672a\u77e5\u7684 action: ${action}` }
    }
  } catch (err) {
    console.error('imageGen error:', err)
    return {
      success: false,
      error: formatError(err),
    }
  }
}

// ========== submit ==========
async function handleSubmit(event) {
  const { prompt, negativePrompt, size } = event

  if (!prompt || !prompt.trim()) {
    return { success: false, error: '\u63d0\u793a\u8bcd\u4e0d\u80fd\u4e3a\u7a7a' }
  }

  const requestBody = {
    model: 'wan2.6-image',
    input: {
      messages: [
        {
          role: 'user',
          content: [{ text: prompt.trim() }],
        },
      ],
    },
    parameters: {
      enable_interleave: true,
      n: 1,
      max_images: 1,
      size: size || '768*768',
      watermark: false,
    },
  }

  if (negativePrompt && negativePrompt.trim()) {
    requestBody.parameters.negative_prompt = negativePrompt.trim()
  }

  const response = await axios.post(SUBMIT_URL, requestBody, {
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${API_KEY}`,
      'X-DashScope-Async': 'enable',
    },
    timeout: 30000,
  })

  const data = response.data
  if (data.output && data.output.task_id) {
    return {
      success: true,
      taskId: data.output.task_id,
      taskStatus: data.output.task_status,
    }
  }

  return {
    success: false,
    error: data.message || (data.output && data.output.message) || '\u63d0\u4ea4\u4efb\u52a1\u5931\u8d25',
    code: data.code,
  }
}

// ========== poll ==========
async function handlePoll(event) {
  const { taskId } = event

  if (!taskId) {
    return { success: false, error: 'taskId \u4e0d\u80fd\u4e3a\u7a7a' }
  }

  const pollUrl = `${BASE_URL}/api/v1/tasks/${taskId}`
  const response = await axios.get(pollUrl, {
    headers: {
      'Authorization': `Bearer ${API_KEY}`,
    },
    timeout: 15000,
  })

  const data = response.data
  const output = data.output || {}
  const taskStatus = (output.task_status || '').toUpperCase()

  if (taskStatus === 'SUCCEEDED') {
    const choices = output.choices || []
    const images = []
    for (const choice of choices) {
      const content = (choice.message && choice.message.content) || []
      for (const item of content) {
        if (item.type === 'image' && item.image) {
          images.push(item.image)
        }
      }
    }
    const results = output.results || []
    for (const result of results) {
      if (result && result.url) {
        images.push(result.url)
      }
    }
    if (output.result_url) {
      images.push(output.result_url)
    }
    const uniqueImages = Array.from(new Set(images))

    return {
      success: uniqueImages.length > 0,
      taskStatus: 'SUCCEEDED',
      images: uniqueImages,
      error: uniqueImages.length > 0 ? undefined : '\u751f\u6210\u6210\u529f\u4f46\u672a\u8fd4\u56de\u56fe\u7247\u5730\u5740',
    }
  }

  if (taskStatus === 'FAILED') {
    return {
      success: false,
      taskStatus: 'FAILED',
      error: data.message || output.message || '\u56fe\u7247\u751f\u6210\u5931\u8d25',
      code: data.code,
    }
  }

  if (!taskStatus) {
    return {
      success: false,
      error: data.message || '\u67e5\u8be2\u4efb\u52a1\u72b6\u6001\u5931\u8d25',
      code: data.code,
    }
  }

  return {
    success: true,
    taskStatus,
  }
}

// ========== publish ==========
async function handlePublish(event) {
  const { imageUrl, prompt, negativePrompt } = event
  const wxContext = cloud.getWXContext()
  const openid = wxContext.OPENID

  if (!openid) {
    return { success: false, error: '\u65e0\u6cd5\u83b7\u53d6\u7528\u6237\u8eab\u4efd' }
  }
  if (!imageUrl) {
    return { success: false, error: '\u56fe\u7247\u5730\u5740\u4e0d\u80fd\u4e3a\u7a7a' }
  }
  if (!prompt || !prompt.trim()) {
    return { success: false, error: '\u63d0\u793a\u8bcd\u4e0d\u80fd\u4e3a\u7a7a' }
  }

  const imageResponse = await axios.get(imageUrl, {
    responseType: 'arraybuffer',
    timeout: 30000,
  })
  const imageBuffer = Buffer.from(imageResponse.data)

  const timestamp = Date.now()
  const randomSuffix = Math.floor(Math.random() * 10000)
  const cloudPath = `images/${openid}_${timestamp}_${randomSuffix}.png`

  const uploadResult = await cloud.uploadFile({
    cloudPath,
    fileContent: imageBuffer,
  })
  const fileID = uploadResult.fileID

  const db = cloud.database()
  const userQuery = await db.collection('users').where({ _openid: openid }).limit(1).get()
  const userInfo = userQuery.data && userQuery.data.length > 0 ? userQuery.data[0] : null

  const nickname = (userInfo && userInfo.nickname) || '\u533f\u540d\u7528\u6237'
  const avatar = (userInfo && userInfo.avatar) || ''

  const imageDoc = {
    imageUrl: fileID,
    prompt: prompt.trim(),
    negativePrompt: (negativePrompt || '').trim(),
    nickname,
    avatar,
    ownerOpenid: openid,
    ownerUserId: (userInfo && userInfo._id) || '',
    ownerWechatId: (userInfo && userInfo.wechatId) || '',
    likeCount: 0,
    collectCount: 0,
    createdAt: db.serverDate(),
  }

  const addResult = await db.collection('images').add({ data: imageDoc })

  if (userInfo) {
    try {
      await db.collection('users').where({ _openid: openid }).update({
        data: {
          posts: db.command.inc(1),
          updatedAt: db.serverDate(),
        },
      })
    } catch (e) {
      console.error('\u66f4\u65b0\u7528\u6237 posts \u5931\u8d25:', e)
    }
  }

  return {
    success: true,
    docId: addResult._id,
    fileID,
    ownerOpenid: openid,
  }
}


async function syncImageCounter(db, imageId, collectionName, counterField) {
  const countRes = await db.collection(collectionName).where({ imageId }).count()
  const total = (countRes && countRes.total) || 0
  await db.collection('images').doc(imageId).update({
    data: {
      [counterField]: total,
    },
  })
  return total
}

async function getUserInteractionRecords(db, collectionName, imageId, openid) {
  const [ownerRes, openidRes] = await Promise.all([
    db.collection(collectionName).where({ imageId, ownerOpenid: openid }).limit(100).get(),
    db.collection(collectionName).where({ imageId, _openid: openid }).limit(100).get(),
  ])

  const merged = [...(ownerRes.data || []), ...(openidRes.data || [])]
  const map = new Map()
  merged.forEach((item) => {
    if (item && item._id) {
      map.set(item._id, item)
    }
  })
  return Array.from(map.values())
}

// like: toggle, one record per user per image
async function handleLike(event) {
  const { imageId } = event
  const wxContext = cloud.getWXContext()
  const openid = wxContext.OPENID

  if (!openid) {
    return { success: false, error: '\u65e0\u6cd5\u83b7\u53d6\u7528\u6237\u8eab\u4efd' }
  }
  if (!imageId) {
    return { success: false, error: '\u56fe\u7247ID\u4e0d\u80fd\u4e3a\u7a7a' }
  }

  const db = cloud.database()
  const records = await getUserInteractionRecords(db, 'likes', imageId, openid)
  const alreadyLiked = records.length > 0

  if (alreadyLiked) {
    await Promise.all(records.map((item) => db.collection('likes').doc(item._id).remove()))
    const likeCount = await syncImageCounter(db, imageId, 'likes', 'likeCount')
    return { success: true, liked: false, count: likeCount }
  }

  await db.collection('likes').add({
    data: {
      imageId,
      ownerOpenid: openid,
      createdAt: db.serverDate(),
    },
  })
  const likeCount = await syncImageCounter(db, imageId, 'likes', 'likeCount')
  return { success: true, liked: true, count: likeCount }
}

// collect: toggle, one record per user per image
async function handleCollect(event) {
  const { imageId } = event
  const wxContext = cloud.getWXContext()
  const openid = wxContext.OPENID

  if (!openid) {
    return { success: false, error: '\u65e0\u6cd5\u83b7\u53d6\u7528\u6237\u8eab\u4efd' }
  }
  if (!imageId) {
    return { success: false, error: '\u56fe\u7247ID\u4e0d\u80fd\u4e3a\u7a7a' }
  }

  const db = cloud.database()
  const records = await getUserInteractionRecords(db, 'collects', imageId, openid)
  const alreadyCollected = records.length > 0

  if (alreadyCollected) {
    await Promise.all(records.map((item) => db.collection('collects').doc(item._id).remove()))
    const collectCount = await syncImageCounter(db, imageId, 'collects', 'collectCount')
    return { success: true, collected: false, count: collectCount }
  }

  await db.collection('collects').add({
    data: {
      imageId,
      ownerOpenid: openid,
      createdAt: db.serverDate(),
    },
  })
  const collectCount = await syncImageCounter(db, imageId, 'collects', 'collectCount')
  return { success: true, collected: true, count: collectCount }
}

function toMillis(value) {
  if (!value) return 0
  if (typeof value === 'number') return value
  if (typeof value === 'string') {
    const ts = Date.parse(value)
    return Number.isNaN(ts) ? 0 : ts
  }
  if (value instanceof Date) return value.getTime()
  if (typeof value === 'object') {
    if (typeof value.getTime === 'function') {
      try {
        return value.getTime()
      } catch (_) {}
    }
    if (typeof value.seconds === 'number') return value.seconds * 1000
  }
  return 0
}

function resolveOwnerOpenid(doc) {
  return (doc && (doc.ownerOpenid || doc._openid)) || ''
}

async function getAllDocs(db, collectionName, batchSize = 100) {
  let offset = 0
  const all = []
  while (true) {
    const res = await db.collection(collectionName).skip(offset).limit(batchSize).get()
    const list = res.data || []
    all.push(...list)
    if (list.length < batchSize) break
    offset += list.length
  }
  return all
}

async function cleanupInteractionCollection(db, collectionName) {
  const docs = await getAllDocs(db, collectionName, 100)
  const keeperMap = new Map()
  const removeIdSet = new Set()
  const affectedImageIdSet = new Set()
  const patchTasks = []

  docs.forEach((doc) => {
    const imageId = doc.imageId || ''
    const ownerOpenid = resolveOwnerOpenid(doc)
    if (imageId) affectedImageIdSet.add(imageId)

    if (!imageId || !ownerOpenid || !doc._id) {
      if (doc._id) removeIdSet.add(doc._id)
      return
    }

    const key = `${imageId}::${ownerOpenid}`
    const prev = keeperMap.get(key)

    if (!prev) {
      keeperMap.set(key, doc)
      return
    }

    const prevTs = toMillis(prev.createdAt)
    const curTs = toMillis(doc.createdAt)
    if (curTs >= prevTs) {
      removeIdSet.add(prev._id)
      keeperMap.set(key, doc)
    } else {
      removeIdSet.add(doc._id)
    }
  })

  for (const doc of keeperMap.values()) {
    if (!doc.ownerOpenid) {
      const ownerOpenid = resolveOwnerOpenid(doc)
      if (!ownerOpenid) continue
      patchTasks.push(
        db.collection(collectionName).doc(doc._id).update({
          data: { ownerOpenid },
        }).catch((err) => {
          console.error(`patch ownerOpenid failed in ${collectionName}:`, err)
        })
      )
    }
  }

  await Promise.all(patchTasks)
  await Promise.all(Array.from(removeIdSet).map((id) =>
    db.collection(collectionName).doc(id).remove().catch((err) => {
      console.error(`remove duplicate failed in ${collectionName}:`, err)
    })
  ))

  return {
    collection: collectionName,
    total: docs.length,
    unique: keeperMap.size,
    removed: removeIdSet.size,
    patched: patchTasks.length,
    affectedImageIds: Array.from(affectedImageIdSet),
  }
}

async function recountImageCounters(db, imageIds, fullRecount = false) {
  let targetImageIds = Array.from(new Set((imageIds || []).filter(Boolean)))
  if (fullRecount) {
    const imageDocs = await getAllDocs(db, 'images', 100)
    targetImageIds = imageDocs.map((item) => item._id).filter(Boolean)
  }

  let updated = 0
  let failed = 0
  for (const imageId of targetImageIds) {
    try {
      const [likeRes, collectRes] = await Promise.all([
        db.collection('likes').where({ imageId }).count(),
        db.collection('collects').where({ imageId }).count(),
      ])
      await db.collection('images').doc(imageId).update({
        data: {
          likeCount: (likeRes && likeRes.total) || 0,
          collectCount: (collectRes && collectRes.total) || 0,
        },
      })
      updated += 1
    } catch (err) {
      failed += 1
      console.error('recount image counters failed:', imageId, err)
    }
  }

  return {
    target: targetImageIds.length,
    updated,
    failed,
  }
}

async function handleCleanupInteractions(event) {
  const db = cloud.database()
  const requiredSecret = process.env.CLEANUP_SECRET || ''
  const { secret = '', fullRecount = true } = event || {}

  if (requiredSecret && secret !== requiredSecret) {
    return { success: false, error: 'cleanup secret invalid' }
  }

  const likeCleanup = await cleanupInteractionCollection(db, 'likes')
  const collectCleanup = await cleanupInteractionCollection(db, 'collects')
  const affectedImageIds = Array.from(new Set([
    ...likeCleanup.affectedImageIds,
    ...collectCleanup.affectedImageIds,
  ]))
  const recount = await recountImageCounters(db, affectedImageIds, !!fullRecount)

  return {
    success: true,
    likeCleanup,
    collectCleanup,
    recount,
  }
}
