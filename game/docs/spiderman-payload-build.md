# Build e distribuição do payload SpiderMan

A workflow `.github/workflows/build-spiderman-payload.yml` constrói a exportação web Godot na revisão upstream fixada e executa `tools/check.py` antes de empacotar. O pacote inclui um manifesto JSON interno com caminho relativo, tamanho e SHA-256 de cada arquivo.

## Executar

No GitHub, abra Actions → Build SpiderMan Android payload → Run workflow na branch `android-spiderman-port`. O resultado é publicado como artifact temporário por sete dias, não como release permanente.

## Limites e segurança

- O ZIP usa ZIP64 e armazenamento sem recompressão, pois os recursos já incluem conteúdo compactado.
- A etapa de empacotamento relê os arquivos para calcular SHA-256 e testa a integridade do ZIP.
- A workflow não publica um APK e não instala nada no telefone.
- O limite de tamanho do artifact e o espaço disponível no runner podem impedir a publicação. Se isso ocorrer, os logs mostrarão o ponto exato; não reduzir a cidade nem omitir arquivos para forçar sucesso.
- O manifesto é dado de integridade, não assinatura criptográfica. A confiança na origem vem da revisão upstream fixada e do artifact produzido pela workflow do repositório.
- O instalador Android deverá rejeitar caminhos absolutos, `..`, duplicatas, entradas não listadas, tamanhos divergentes e hashes divergentes, e só ativar a nova versão depois de validar todo o pacote.
