'use client';

export type GirisProps = { inviteToken: string | null; bootstrapAvailable: boolean; onDone: () => void };
export default function GirisScreen(props: GirisProps) {
  return <button type="button" onClick={props.onDone}>Giriş</button>;
}
