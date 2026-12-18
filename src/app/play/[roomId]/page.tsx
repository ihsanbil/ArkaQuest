import { Arena } from "@/components/Arena";

export default async function PlayPage({ params }: PageProps<"/play/[roomId]">) {
  const { roomId } = await params;
  return <Arena roomId={roomId} />;
}
