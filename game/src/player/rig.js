const FIXED = {
  hips: 'hip',
  hip: 'hip',
  spine: 'spine_01',
  spine1: 'spine_02',
  spine2: 'spine_03',
  neck: 'neck',
  head: 'head',
  headtopend: 'head_end',
  lefttoeend: 'foot_end_l',
  righttoeend: 'foot_end_r',
  leftshoulder: 'shoulder_l',
  leftarm: 'upperarm_l',
  leftforearm: 'lowerarm_l',
  lefthand: 'hand_l',
  rightshoulder: 'shoulder_r',
  rightarm: 'upperarm_r',
  rightforearm: 'lowerarm_r',
  righthand: 'hand_r',
  leftupleg: 'upperleg_l',
  leftleg: 'lowerleg_l',
  leftfoot: 'foot_l',
  lefttoebase: 'ball_l',
  rightupleg: 'upperleg_r',
  rightleg: 'lowerleg_r',
  rightfoot: 'foot_r',
  righttoebase: 'ball_r'
}

export function spideruniverseRigName(value) {
  const original = String(value ?? '').trim()

  if (original === 'GLTF_created_0_rootJoint') return 'root'
  if (original.toLowerCase() === 'root') return 'root'

  let raw = original
    .replace(/^.*[|/]/, '')
    .replace(/^.*mixamorig[:_.\s-]?/i, '')
    .replace(/(?:[_ .-]\d+)$/, '')

  const key = raw.replace(/[^a-z0-9]/gi, '').toLowerCase()

  if (FIXED[key]) return FIXED[key]

  const finger = key.match(
    /^(left|right)hand(thumb|index|middle|ring|pinky)([1234])$/
  )

  if (finger) {
    const side = finger[1] === 'left' ? 'l' : 'r'
    return finger[3] === '4'
      ? `${finger[2]}_end_${side}`
      : `${finger[2]}_0${finger[3]}_${side}`
  }

  // Some exporters append a numeric node ID without a separator.
  const withoutId = key.replace(/\d+$/, '')
  if (FIXED[withoutId]) return FIXED[withoutId]

  return original
}
