// Remove only the oversized web-wing node from the original Miles GLB.
export function removeSpideruniverseWebWing(doc) {
  const nodes = doc.getRoot().listNodes()
  const matches = nodes.filter(node => node.getName() === 'Object_16')
  if (matches.length !== 1) {
    throw new Error(`Esperava um nó Object_16 no GLB; encontrei ${matches.length}.`)
  }

  const wingNode = matches[0]
  const wingMesh = wingNode.getMesh()
  if (!wingMesh || wingMesh.getName() !== 'Object_5' || !wingNode.getSkin()) {
    throw new Error('Object_16 não contém a malha esquelética Object_5 esperada.')
  }

  const vertexCount = wingMesh.listPrimitives().reduce(
    (sum, primitive) => sum + (primitive.getAttribute('POSITION')?.getCount() ?? 0), 0
  )
  if (vertexCount !== 1483) {
    throw new Error(`Object_5 mudou de geometria: ${vertexCount} vértices; esperado 1483.`)
  }

  // The front lenses are two distinct white meshes and must survive.
  for (const [nodeName, meshName] of [['Object_9','Object_1'],['Object_13','Object_3']]) {
    const eyeNode = nodes.find(node => node.getName() === nodeName)
    const eyeMesh = eyeNode?.getMesh()
    if (!eyeMesh || eyeMesh.getName() !== meshName) {
      throw new Error(`A malha facial ${nodeName}/${meshName} não foi encontrada; remoção cancelada.`)
    }
    if (eyeMesh.listPrimitives()[0]?.getMaterial()?.getName() !== 'material_0') {
      throw new Error(`A malha facial ${nodeName} perdeu o material branco original.`)
    }
  }

  wingNode.setMesh(null)
  wingNode.setSkin(null)
  if (wingNode.getMesh() || wingNode.getSkin()) {
    throw new Error('Não foi possível separar Object_16 do personagem.')
  }

  return {nodeName:'Object_16',meshName:wingMesh.getName(),vertexCount}
}
