// Les coulisses en texte simple, pour un téléphone, un éditeur ou un terminal. L'application en reprend les morceaux.
import type { Attente, FrontLigne, Releve } from '../../types'
import type { Elements } from './briques'
import { enClair, ilYa, nomDossier } from './regle'
import { COULEUR_CHANTIER, groupesDans } from './releve'

export type CommandesAtelier = {
  actualiser: () => unknown
  marquerFaite: (id: string) => unknown
  ajouter: (saisie: string) => unknown
}

export const enteteReleve = (el: Elements, releve: Releve | null, estEnCours: boolean, maintenant: number, c: CommandesAtelier) => {
  const { Box, Text, Button } = el
  const etat = estEnCours ? 'Updating…' : releve ? `Updated ${ilYa(releve.faitA, maintenant)}` : 'Not up to date yet.'
  return (
    <Box flexDirection="row" justifyContent="space-between" alignItems="center">
      <Text dimColor>{etat}</Text>
      <Button key="actualiser" label="Refresh" onPress={() => c.actualiser()} />
    </Box>
  )
}

// Le front ne garde que ses 15 derniers « fait » : pas de barre ici, elle ferait passer ce compte tronqué pour un avancement.
const FAITS_MAX = 15
export const direFaits = (f: FrontLigne) =>
  `${f.faits >= FAITS_MAX ? `${FAITS_MAX}+` : f.faits} recent results · ${f.restent} to do${f.bloques ? ` · ${f.bloques} blocked` : ''}`

const chantiers = (el: Elements, { fronts }: Releve) => {
  const { Box, Text } = el
  if (fronts.length === 0) return null
  return (
    <Box flexDirection="column" gap={1}>
      <Text bold>By folder: recently done and left to do (indicative)</Text>
      {fronts.map(f => (
        <Box key={`front-${f.front}`} flexDirection="column" gap={0}>
          <Text>
            <Text bold>{nomDossier(f.front)}</Text>
            <Text dimColor>{`  ${direFaits(f)}`}</Text>
          </Text>
          {f.prochain !== '' && <Text dimColor>{`Next move: ${f.prochain}`}</Text>}
        </Box>
      ))}
    </Box>
  )
}

// Un oui demandé il y a longtemps n'attend sans doute plus : il se dit avec son âge, et se range à part.
const JOUR = 24 * 3600_000
const VIEILLE = 21 * JOUR
export const estVieille = (a: Attente, maintenant: number) => maintenant - Date.parse(a.depuis) > VIEILLE
const direAge = (a: Attente, maintenant: number) => {
  const jours = Math.floor((maintenant - Date.parse(a.depuis)) / JOUR)
  if (!Number.isFinite(jours)) return ''
  return jours <= 0 ? 'today' : jours === 1 ? 'yesterday' : `${jours} days ago`
}

export const lignesAttentes = (el: Elements, liste: Attente[], maintenant: number, c: CommandesAtelier) => {
  const { Box, Text, Button, Link } = el
  return liste.map(attente => (
    <Box key={`attente-${attente.id}`} flexDirection="row" gap={1} alignItems="flex-start">
      <Box flexDirection="column" flexGrow={1} flexShrink={1}>
        <Text>
          <Text color={COULEUR_CHANTIER} bold>
            {attente.chantier}
          </Text>
          {'  '}
          {attente.texte}
          <Text dimColor>{`  ${direAge(attente, maintenant)}`}</Text>
        </Text>
        {attente.lien && <Link href={attente.lien} label="Open the page" />}
      </Box>
      <Button key={`fait-${attente.id}`} label="Done" onPress={() => c.marquerFaite(attente.id)} />
    </Box>
  ))
}

export const attentes = (el: Elements, liste: Attente[], maintenant: number, c: CommandesAtelier) => {
  const { Box, Text } = el
  // L'application mobile ne dessine pas encore de champ : l'ajout s'y fait depuis l'ordinateur.
  const Input = 'Input' in el ? el.Input : null
  return (
    <Box flexDirection="column" gap={1}>
      <Text bold>{`Waiting for your OK (${liste.length})`}</Text>
      {liste.length === 0 && <Text dimColor>Nothing waiting.</Text>}
      {lignesAttentes(el, liste, maintenant, c)}
      {Input && (
        <Input
          key="ajouter"
          placeholder="Add something to do: “Project: text”"
          submitLabel="Add"
          onSubmit={(valeur: string) => void c.ajouter(valeur)}
        />
      )}
    </Box>
  )
}

const conversations = (el: Elements, { sessions, erreurSessions }: Releve, maintenant: number) => {
  const { Box, Text } = el
  return (
    <Box flexDirection="column" gap={1}>
      <Text bold>Conversations</Text>
      {erreurSessions && <Text color="warning">{`Conversations unreadable: ${erreurSessions}`}</Text>}
      {groupesDans(sessions).map(groupe => (
        <Box key={`groupe-${groupe}`} flexDirection="column" gap={1}>
          <Text color={COULEUR_CHANTIER} bold>
            {groupe}
          </Text>
          {sessions
            .filter(session => session.groupe === groupe)
            .map(session => (
              <Box key={`session-${session.id}`} flexDirection="column" paddingLeft={2}>
                <Text>
                  <Text color={session.enCours ? 'success' : 'inactive'}>{session.enCours ? '● ' : '○ '}</Text>
                  <Text>{session.titre}</Text>
                  <Text dimColor>{`  ${session.enCours ? 'working' : ilYa(session.activiteMs, maintenant)}`}</Text>
                </Text>
                {session.rapport !== '' && <Text dimColor>{enClair(session.rapport)}</Text>}
              </Box>
            ))}
        </Box>
      ))}
    </Box>
  )
}

const combien = (n: number, un: string, plusieurs: string) => (n > 0 ? `${n} ${n > 1 ? plusieurs : un}` : '')

export const depots = (el: Elements, { depots: liste }: Releve) => {
  const { Box, Text } = el
  return (
    <Box flexDirection="column" gap={1}>
      <Text bold>Work backup</Text>
      {liste.map(depot => (
        <Text key={`depot-${depot.nom}`}>
          <Text>{depot.nom}</Text>
          {'  '}
          {depot.erreur ? (
            <Text color="warning">illisible</Text>
          ) : depot.enAvance === 0 && depot.nonCommites === 0 ? (
            <Text color="success">everything is saved</Text>
          ) : (
            <Text color="warning">{[combien(depot.nonCommites, 'file not saved yet', 'files not saved yet'), combien(depot.enAvance, 'version not pushed yet', 'versions not pushed yet')].filter(Boolean).join(' · ')}</Text>
          )}
        </Text>
      ))}
    </Box>
  )
}

export const atelier = (el: Elements, releve: Releve | null, maintenant: number, c: CommandesAtelier): (JSX.Element | null)[] =>
  releve ? [attentes(el, releve.attentes, maintenant, c), chantiers(el, releve), conversations(el, releve, maintenant), depots(el, releve)] : []
