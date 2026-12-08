// Lecture du journal verbeux de yt-dlp (-v) : combien de requêtes réseau
// une extraction a réellement coûté. Sert à choisir la configuration la plus légère.

/** Lignes « [youtube] <id>: Downloading … » : une par requête vers YouTube. */
export function countRequests(verboseStderr: string): number {
  return verboseStderr.split('\n').filter((l) => /^\[youtube\][^:]*: Downloading /.test(l)).length;
}
