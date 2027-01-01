# SPIDER SURGE — inventário de migração

## Origem analisada
- Pacote: `Windows.zip` (build Windows de SPIDER SURGE).
- Engine/runtime: Unity 2020.3.10f1, Mono.
- Assembly principal: `SPIDER SURGE_Data/Managed/Assembly-CSharp.dll` (168,448 bytes).
- Dependências identificadas: Unity Input System, Cinemachine, Unity Timeline, URP e TextMeshPro.
- Dados Unity: `globalgamemanagers.assets`, `resources.assets`, `sharedassets0.assets` a `sharedassets2.assets`, arquivos `.resS` e `.resource`.

## Sistemas identificados no Assembly-CSharp
A inspeção das strings/metadados do assembly revelou nomes de tipos, métodos e campos relacionados a:
- `SpidermanController`, `ThirdPersonController`, `PlayerManager`, `StarterAssetsInputs`.
- `SwingController`, `DoSwingAction`, `Swing`, `Swinging`, `rope`, `anchor_position`, `last_AnchorPosition`.
- `ApplyGravity`, `JumpAndGravity`, `JumpHeight`, `JumpTimeout`, `CapMaxSpeed`, `SpeedChangeRate`.
- `CameraFollow`, `CameraFollowSetup`, `CameraLook`, `CameraModes`, `SetCameraFollowPosition`, `SetCameraZoom`, `ShakeCamera`.
- Combate: `PlayPunchAnimation`, `LeftPunch`, `RightPunch`, `LeftKick`, `RightKick`, `TakeDamage`, `health`, `isPunching`, `selectedAttack`.
- Referências de cena/UI: `missionUI`, `healthText`, `selectedAttackText`.

Esses nomes são evidência de símbolos presentes no assembly, não uma confirmação de que todos os sistemas estejam completos ou utilizáveis no build.

## Estratégia de portabilidade para Spideruniverse (Three.js)
| Origem Unity | Destino Three.js | Estratégia |
|---|---|---|
| CharacterController / ThirdPersonController | controlador cinemático do player | Reimplementar movimento, aceleração, salto e gravidade usando o motor existente |
| SwingController / rope / anchor | sistema de teia | Mapear estados, ponto de ancoragem, comprimento de corda, tensão e conservação de velocidade; validar contra o sistema de traversal atual |
| Cinemachine | câmera third-person | Adaptar follow, look, zoom, limites e shake ao rig de câmera atual |
| Animator / clips | AnimationMixer + pose procedural | Extrair clips quando possível; converter rig e retarget para Mixamo/GLB |
| Punch/kick/TakeDamage | combate | Recriar estados, hit windows, cooldowns e feedback; não copiar nomes sem lógica validada |
| Unity UI / TextMeshPro | HUD web | Recriar HUD com HTML/CSS e estado do jogo |

## Nomes de recursos reconhecidos nos containers Unity

A leitura de strings dos containers de assets (não uma extração de objetos) também encontrou:
- Personagem/recursos: `Spider-Man`, `SpiderMan 1`, `Spider-Man Atlas`, `Spider-Man Atlas Material`, `body1A`, `M_Armature_Body`, `M_MED_Lateral_Body`, `Spiderman_Head_D`, `Spiderman_Body_D`, `Spiderman_Gloves_D`, `Spiderman_Webshooter_D`, `Spiderman_EyeLine_D`, `Armature_Body_AlbedoTransparency`, `Armature_Body_Normal`, `SpiderMan_MT.tga`.
- Web shooters: `WebShooters`.
- Cenário: `Buildings`, `Buildings 1`, `glass_building_tex`, `TexturesCom_BuildingsHighRise0607_1_S`, `TexturesCom_BuildingsHighRise0639_5_seamless_S`, `TexturesCom_HighRiseGlass0056_1_seamless_S`, `TexturesCom_HighRiseGlass0110_4_seamless_S`, `Seamless-Black-Asphalt-Road-Texture`.
- Materiais/shaders incluem propriedades de fachada e planos de troca: `_FACADETEXTURE_ON`, `_SWITCHPLANE_ON`, `_FacadeTexture`, `_PropLayerToggle`, `_TogglePropLayer`.

Esses nomes permitem priorizar a extração do personagem, dos lançadores de teia e das texturas urbanas; ainda não provam que cada recurso esteja completo ou ligado a um objeto específico.

## O que ainda não foi extraído
- Meshes, texturas, materiais, AudioClips, AnimationClips, Avatar e hierarquia de GameObjects dentro dos bundles/assets.
- Corpos de métodos C# e IL legível da DLL.
- Configurações completas das cenas e prefabs.

O ambiente desta análise não dispõe de UnityPy/AssetRipper/Il2CppDumper nem runtime .NET/ILSpy. Portanto, não foram fabricados arquivos GLB, animações ou código Three.js a partir dos dados binários. A extração real exige processar os assets Unity com uma ferramenta compatível e então validar cada exportação.

## Regras de integração
1. Não adicionar DLLs Unity nem arquivos `.assets` diretamente ao bundle web/Android.
2. Exportar apenas recursos identificados e necessários (GLB, PNG/KTX2, OGG/WAV, JSON de animação).
3. Otimizar modelos e texturas para memória/GPUs móveis.
4. Reimplementar C# em JavaScript/Three.js; não tratar código compilado como código-fonte.
5. Manter o motor de traversal atual como base até que cada substituição passe testes.
6. Trabalhar na branch `full-traversal-rewrite`; não alterar `main` sem autorização explícita.

## Ferramentas de extração adicionadas
- Script: `tools/unity-extraction/extract_spider_surge.py` — inventaria objetos e exporta texturas PNG, sprites PNG, meshes OBJ, amostras de áudio WAV e árvores JSON para AnimationClip/Animator/Avatar/GameObject/Transform/SkinnedMeshRenderer/MonoBehaviour/Material.
- Notebook Android/Colab: `tools/unity-extraction/Spider-Surge_Unity_Extraction.ipynb` — monta o Google Drive, instala UnityPy 1.25.4, extrai `Windows.zip`, executa o script e salva `spider_surge_export.zip` no Drive.
- Limitação: o exportador inicial não reconstrói automaticamente o rig completo nem converte AnimationClip/Avatar em GLB. O OBJ dos meshes é geometria estática e não deve ser confundido com um personagem animável.
- O processamento real ainda precisa ser executado no Colab sobre o ZIP; nenhum asset exportado foi validado nesta etapa.

## Próximas etapas técnicas
1. Processar `sharedassets*.assets` e respectivos `.resS/.resource` com AssetRipper ou UnityPy.
2. Inventariar GameObjects, Meshes, Textures, Materials, AudioClips, AnimationClips e Avatars.
3. Exportar primeiro o personagem principal e seus clips, preservando bind pose e hierarquia.
4. Exportar/validar cenário e recursos de gameplay em lotes.
5. Implementar adaptadores de swing/câmera/combate com testes unitários e profiling Android.
