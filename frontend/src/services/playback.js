import { api } from './api'

const config = (token, signal) => ({ headers: { Authorization: `Bearer ${token}` }, signal })

export async function getPlayback(mediaType, id, token, signal) {
  const { data } = await api.get(`/stream/${mediaType}/${id}`, config(token, signal))
  const sampleUrl = 'https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4'
  if (!data || data.sample_url !== sampleUrl || (
    data.kind === 'youtube'
      ? !/^[a-zA-Z0-9_-]{11}$/.test(data.video_id) || data.source_key !== `youtube:${data.video_id}`
      : data.kind !== 'sample' || data.source_key !== 'sample:flower'
  )) throw new Error('Invalid playback response')
  return data
}

export async function getHistory(token, signal) {
  const { data } = await api.get('/history', config(token, signal))
  if (!Array.isArray(data) || data.some((entry) => (
    !entry || !Number.isSafeInteger(entry.tmdb_id) || !['movie', 'tv'].includes(entry.media_type)
    || typeof entry.source_key !== 'string' || !Number.isFinite(entry.position_seconds)
    || entry.position_seconds < 0 || !Number.isFinite(entry.duration_seconds)
    || entry.duration_seconds < 0 || entry.position_seconds > entry.duration_seconds
  ))) throw new Error('Invalid history response')
  return data
}

export async function saveProgress(token, progress) {
  await api.post('/history', progress, config(token))
}
