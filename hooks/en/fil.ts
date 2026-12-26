// Les conversations vues par l'application : le serveur qui les liste, et le texte de ce qu'il répond.
export const SERVEUR_SESSIONS = 'ccd_session_mgmt'

export const texteDe = (resultat: { content: { type: string; text?: string }[] }) => resultat.content.map(bloc => (bloc.type === 'text' ? (bloc.text ?? '') : '')).join('\n')
