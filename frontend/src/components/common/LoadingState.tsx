export default function LoadingState({ message }: { message: string }) {
  return <div className="loading-state" role="status">
    <span>{message}</span>
  </div>;
}
