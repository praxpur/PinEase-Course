import { reactive } from 'vue'

export const GITHUB_USER = 'praxpur'

export const profile = reactive({
  login: 'praxpur',
  name: 'Praxpur',
  bio: '记录技术、设计与生活。',
  company: 'UJN',
  location: 'JiNan, China',
  blog: 'https://www.blog.proletlib.xyz',
  twitter: 'qing1435',
  avatar: 'https://github.com/praxpur.png',
  url: 'https://github.com/praxpur',
  followers: 0,
  following: 0,
  publicRepos: 2,
  since: '2024',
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
    name: 'PraxBlog-Template',
    desc: '基于 Vue 3 与 Material Design 3 的个人博客模板，包含动态取色、液态玻璃底栏与视差粒子动效。',
    lang: 'Vue',
    stars: 0,
    url: 'https://github.com/praxpur',
  },
])

export const langColor = {
  Vue: '#41b883',
  Python: '#3572A5',
  'C#': '#178600',
  JavaScript: '#f1e05a',
  TypeScript: '#3178c6',
  'C++': '#f34b7d',
  C: '#555555',
}

let fetched = false
export async function refreshFromGitHub() {
  if (fetched) return
  fetched = true
  try {
    const [uRes, rRes] = await Promise.all([
      fetch(`https://api.github.com/users/${GITHUB_USER}`),
      fetch(`https://api.github.com/users/${GITHUB_USER}/repos?sort=updated&per_page=6`),
    ])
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
  
    if (rRes.ok) {
      const list = await rRes.json()
      if (Array.isArray(list) && list.length) {
        const mapped = list
          .filter((r) => !r.fork)
          .slice(0, 4)
          .map((r) => ({
            name: r.name,
            desc: r.description || '暂无简介',
            lang: r.language || null,
            stars: r.stargazers_count || 0,
            url: r.html_url,
          }))
        if (mapped.length) repos.splice(0, repos.length, ...mapped)
      }
    }
  } catch {
    // 离线或限流时保留本地默认数据
  }
}
