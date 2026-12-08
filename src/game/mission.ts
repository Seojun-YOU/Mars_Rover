import type { GameState } from './state'

export type MissionStatus = 'playing' | 'success' | 'failed'

// 남은 샘플이 없으면 성공. 샘플이 남았는데 채집 비용(3)보다 fuel이 적으면 실패
export function missionStatus({ samples, fuel }: GameState): MissionStatus {
  if (samples.length === 0) return 'success'
  return fuel < 3 ? 'failed' : 'playing'
}
