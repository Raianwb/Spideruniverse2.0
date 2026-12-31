import { Vector3 } from 'three'

// Bind the web outlet to the actual hand bone, not a forearm/hand weighted
// midpoint. The bind-space point comes from the cuff eyelet in millimetres.
export function bindWebSocket(bindPoint, bone, inverseBind) {
  if (!bindPoint?.isVector3 || !bone?.matrixWorld || !inverseBind?.isMatrix4) {
    throw new TypeError('Web socket requires a bind-space point, hand bone and inverse bind matrix.')
  }
  return {
    point: bindPoint.clone().multiplyScalar(.001).applyMatrix4(inverseBind),
    bone
  }
}

// Called after the complete character pose and world matrices are updated.
export function updateWebSocket(exit, target = new Vector3()) {
  if (!exit?.point?.isVector3 || !exit?.bone?.matrixWorld) {
    throw new TypeError('Web socket has not been bound to a valid hand bone.')
  }
  return target.copy(exit.point).applyMatrix4(exit.bone.matrixWorld)
}
