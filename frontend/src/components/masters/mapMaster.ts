import type { ApiMaster, Master } from '../../types'

export function formatExperience(years: number): string {
  const lastDigit = years % 10
  const lastTwoDigits = years % 100

  let word = 'лет'

  if (lastDigit === 1 && lastTwoDigits !== 11) {
    word = 'год'
  } else if (
    [2, 3, 4].includes(lastDigit) &&
    !(lastTwoDigits >= 12 && lastTwoDigits <= 14)
  ) {
    word = 'года'
  }

  return `${years} ${word}`
}

export function mapMaster(master: ApiMaster): Master {
  return {
    id: master.id,
    name: `${master.first_name} ${master.last_name}`,
    experience: formatExperience(master.experience),
    experienceYears: master.experience,
    position: 'Мастер салона',
    specialization:
      master.description ?? 'Описание пока не добавлено.',
    description: master.description,
    avatar: master.photo_url ?? undefined,
    status: master.status,
  }
}
