import { reactive } from 'vue'

export const GITHUB_USER = 'praxpur'

export const profile = reactive({
  login: 'praxpur',
  name: 'Praxpur',
  bio: '记录技术、设计与生活。',
  company: '🏫University Of JiNan',
  location: '🗺️China',
  blog: 'https://www.blog.proletlib.xyz',
  twitter: 'qing1435',
  avatar: 'https://github.com/praxpur.png',
  url: 'https://github.com/praxpur',
  followers: 23,
  following: 86,
  publicRepos: 18,
  since: '🗓️2021',
})

export const repos = reactive([
  {
    name: 'PinEase',
    desc: '在设备本地运行的坐姿与用眼提醒应用，基于 MediaPipe Pose Landmarker 与 7 通道防抖检测算法。',
    lang: 'TypeScript',
    stars: 0,
    url: 'https://github.com/praxpur/PinEase',
  },
  {
    name:'AStep-Agent',
    desc:'面向Web 前端开发教材的项目教学与自学的智能助学工作台。',
    lang:'TypeScript',
    stars: 0,
    url:'https://github.com/praxpur/AStep-Agent'
  },
  {
    name:'UJNGateSnap',
    desc:'门禁照片处理工具，适用于济南大学“智慧济大”企业微信，支持照片导出和生成视频。',
    lang:'Python',
    stars:0,
    url:'https://github.com/praxpur/UJNGateSnap'
  },
   {
    name:'Ace',
    desc:'超星学习通和智慧树/知到统一刷课平台。',
    lang:'Python',
    stars:2,
    url:'https://github.com/praxpur/Ace'
  },
])

export const langColor = {
  Vue: '#41b883',
  Python: '#3572A5',
  JavaScript: '#f1e05a',
  TypeScript: '#3178c6',
}

let fetched = false
export async function refreshFromGitHub() {
  if (fetched) return
  fetched = true
  try {
    const uRes = await fetch(`https://api.github.com/users/${GITHUB_USER}`)
    if (uRes.ok) {
      const u = await uRes.json()
      if (u.name) profile.name = u.name
      if (u.login) profile.login = u.login
      if (u.bio) profile.bio = u.bio
      if (u.company) profile.company = u.company
      if (u.location) profile.location = u.location
      if (u.blog) profile.blog = u.blog.startsWith('http') ? u.blog : `https://${u.blog}`
      if (u.twitter_username) profile.twitter = u.twitter_username
      if (u.avatar_url) profile.avatar = u.avatar_url
      if (u.html_url) profile.url = u.html_url
      if (typeof u.followers === 'number') profile.followers = u.followers
      if (typeof u.following === 'number') profile.following = u.following
      if (typeof u.public_repos === 'number') profile.publicRepos = u.public_repos
      if (u.created_at) profile.since = u.created_at.slice(0, 4)
    }
  } catch {
    // 离线或限流时保留本地默认数据
  }
}
