// Un fichier que plusieurs conversations écrivent en même temps : une à la fois, et jamais à moitié.
//
//   const liberer = prendre(cible);   // crée <cible>.lock en 'wx' (contenu : le pid), attend jusqu'à 30 s
//   ... relire cible, modifier ...
//   ecrireAtomique(cible, texte);     // temporaire propre au processus, puis renommage
//   liberer();                        // aussi appelé à la sortie du processus
//
// Un verrou est orphelin s'il a plus de 10 s, ou plus de 1 s et que son processus n'existe plus.
// Reprise : une seule à la fois (garde <cible>.lock.reprise en 'wx') ; sous la garde, on revérifie, on renomme
// le verrou vers un nom unique, on vérifie que c'est bien celui jugé orphelin, puis on recrée le sien en 'wx'.
// Limite connue : un détenteur vivant qui garde le verrou plus de 10 s peut se le voir reprendre (c'est voulu).
import fs from "node:fs";

const OCCUPE = ["EEXIST", "EPERM", "EACCES", "EBUSY"];
const pause = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
const alea = () => Math.random().toString(36).slice(2);

export function prendre(cible) {
  const lock = cible + ".lock";
  const moi = String(process.pid);
  const debut = Date.now();
  for (;;) {
    try {
      const fd = fs.openSync(lock, "wx");
      fs.writeSync(fd, moi);
      fs.closeSync(fd);
      const liberer = () => {
        process.removeListener("exit", liberer);
        try { if (fs.readFileSync(lock, "utf8") === moi) fs.unlinkSync(lock); } catch {}
      };
      process.on("exit", liberer);
      return liberer;
    } catch (e) {
      if (!OCCUPE.includes(e.code)) throw e;
    }
    if (orphelin(lock) !== null && reprendre(lock)) continue;
    // Même sortie qu'avant le module partagé : une ligne « ERREUR : … » et le code 1, pas une pile Node.
    if (Date.now() - debut > 30000) { console.error("ERREUR : verrou occupé depuis 30 s : " + lock); process.exit(1); }
    pause(10 + Math.random() * 40);
  }
}

// Contenu du verrou s'il est orphelin, sinon null.
function orphelin(lock) {
  try {
    const age = Date.now() - fs.statSync(lock).mtimeMs;
    const vu = fs.readFileSync(lock, "utf8");
    const pid = Number(vu) || 0;
    let mort = false;
    if (pid) { try { process.kill(pid, 0); } catch (k) { mort = k.code === "ESRCH"; } }
    // Un verrou vide (processus mort entre la création et l'écriture du pid) est orphelin après 10 s : vu vaut alors "".
    return age > 10000 || (vu && mort && age > 1000) ? vu : null;
  } catch { return null; }
}

// Les reprises sont sérialisées par <lock>.reprise (créé en 'wx') : sous cette garde, on revérifie que le
// verrou est toujours orphelin, on le renomme vers un nom unique, on contrôle son contenu, puis l'appelant
// recrée le sien en 'wx'. Une garde laissée par un processus mort est effacée après 5 s.
function reprendre(lock) {
  const garde = lock + ".reprise";
  try { fs.closeSync(fs.openSync(garde, "wx")); }
  catch {
    try { if (Date.now() - fs.statSync(garde).mtimeMs > 5000) fs.unlinkSync(garde); } catch {}
    return false;
  }
  try {
    const vu = orphelin(lock);
    if (vu === null) return true; // déjà repris ou libéré : retenter 'wx'
    const orph = `${lock}.${process.pid}.${alea()}.orphelin`;
    fs.renameSync(lock, orph);
    let c = null;
    try { c = fs.readFileSync(orph, "utf8"); } catch {}
    if (c !== vu) { try { fs.linkSync(orph, lock); } catch {} } // verrou neuf saisi par erreur : remis en place
    try { fs.unlinkSync(orph); } catch {}
    return true;
  } catch { return false; }
  finally { try { fs.unlinkSync(garde); } catch {} }
}

// Écriture atomique : fichier temporaire propre au processus, puis renommage (réessayé si Windows le refuse un instant).
export function ecrireAtomique(cible, texte) {
  const tmp = `${cible}.${process.pid}.${alea()}.tmp`;
  fs.writeFileSync(tmp, texte);
  for (let n = 0; ; n++) {
    try { fs.renameSync(tmp, cible); return; }
    catch (e) {
      if (n >= 50 || !["EPERM", "EACCES", "EBUSY"].includes(e.code)) { try { fs.unlinkSync(tmp); } catch {} throw e; }
      pause(20);
    }
  }
}
