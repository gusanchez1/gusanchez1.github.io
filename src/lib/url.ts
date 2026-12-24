/** Endereço interno respeitando o BASE_PATH (ex.: publicação em /nome-do-repositorio/). */
export const comBase = (caminho = '') => `${import.meta.env.BASE_URL.replace(/\/$/, '')}/${caminho}`;

/** Endereço absoluto, para canônico, Open Graph e mapa do site. */
export const absoluto = (caminho: string, site: URL | undefined) => new URL(comBase(caminho), site).href;
