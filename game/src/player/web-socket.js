import { Vector3 } from 'three'

// spool() measures the cuff eyelet in the character's bind space (metres
// after its millimetre conversion). table.bind is the bone-local ->
// character-bind matrix. The skinning inverseBindMatrix is mesh-local and
// is not interchangeable when the GLB mesh/node has its own transform.
export function bindWebSocket(bindPoint, bone, boneBindMatrix) {
  if (!bindPoint?.isVector3 || !bone?.matrixWorld || !boneBindMatrix?.isMatrix4) {
    throw new TypeError('Web socket requires a bind-space point, hand bone and bone bind matrix.')
  }
  const boneBindInverse = boneBindMatrix.clone().invert()
  return {
    point: bindPoint.clone().multiplyScalar(.001).applyMatrix4(boneBindInverse),
    bone
  }
}

// Called after the complete character pose and all parent transforms update.
export function updateWebSocket(exit, target = new Vector3()) {
  if (!exit?.point?.isVector3 || !exit?.bone?.matrixWorld) {
    throw new TypeError('Web socket has not been bound to a valid hand bone.')
  }
  return target.copy(exit.point).applyMatrix4(exit.bone.matrixWorld)
}
