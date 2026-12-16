# Galeria de referências V0.6

A página inicial agora inclui um catálogo com 15 produções, dividido em cinco métodos, cinco projetos e cinco revisões. O componente carrega `/referencias/manifest.json` e só habilita a reprodução de entradas presentes no manifesto. Sem o manifesto, apresenta um aviso explícito; erros de mídia também são informados.

## Publicar arquivos

Extraia o pacote CrieSeuVideo_Midia_Site.zip na raiz desta branch. A pasta public/referencias deve conter 15 MP4s, 15 JPGs e manifest.json. Revise a autorização de publicação dos exemplos antes de integrar a branch pública. O vídeo exato produzido no Modo IA ainda requer identificação; não se atribui essa origem a outro vídeo.

## Validação antes de integrar

- npm ci (ou o gerenciador correspondente ao lockfile), npm run build e npm test.
- Execute o teste existente scripts/launch-funnel-browser-qa.mjs com o servidor na porta indicada pelo script e Playwright instalado.
- Em 360, 390, 768 e 1440 px, confira os três filtros (cinco cartões cada), reprodução, pausa, troca de vídeo, áudio quando presente, navegação e ausência de overflow horizontal.
- Confirme que cada URL de mídia retorna o arquivo correspondente, não o fallback HTML.
- Verifique o fluxo Google e o Pix em sandbox separadamente; esta alteração não modifica autenticação nem cobrança.
- 3D e os demais estilos são referências de pesquisa, não promessas de acesso no estúdio atual.

Não integre nem publique automaticamente sem os arquivos e a validação do build.
