# Modelos locais do Spideruniverse

O personagem principal está incluído em `models/SpideruniversePlayer.glb`.

O GLB avulso enviado pelo usuário foi escolhido porque já incorpora sua textura e é o formato de entrada do empacotador. Ele contém uma textura PNG de 1024 × 1024. O ZIP alternativo contém um projeto de Blender de backup (`.blend1`) e uma textura PNG também de 1024 × 1024; portanto, não há vantagem de resolução comprovada e seria necessário exportá-lo no Blender.

O GLB usa um rig Mixamo com seis malhas skinned. `src/player/atelier.js` combina essas malhas e mapeia as juntas Mixamo para o rig procedural esperado pelo jogo.

Atribuição do modelo: veja `ATTRIBUTION.md`. A licença CC BY 4.0 exige atribuição ao autor e preservação das informações da fonte/licença.
