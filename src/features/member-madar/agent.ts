// The members' «مدار» agent on ElevenLabs (written by `npm run voice:setup-members`). Not a secret: sessions still
// need a signed URL made with the server's API key. ELEVENLABS_MEMBER_AGENT_ID overrides it.
export const MEMBER_AGENT_ID = "agent_5401ma4h11wrf288f08ktqg2f3v6";

export const memberAgentId = () => process.env.ELEVENLABS_MEMBER_AGENT_ID || MEMBER_AGENT_ID || null;
