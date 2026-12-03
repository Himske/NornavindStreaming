export default function ErrorMessage({ message, onRetry }) {
  return (
    <div className="row-state" role="alert">
      <p>{message}</p>
      {onRetry && <button className="retry-button" type="button" onClick={onRetry}>Try again</button>}
    </div>
  )
}
