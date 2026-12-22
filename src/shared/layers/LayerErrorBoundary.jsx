import { Component } from 'react'

/** Keeps one broken layer from taking down the whole page. `what` says which part it holds. */
export default class LayerErrorBoundary extends Component {
  state = { error: null }

  static getDerivedStateFromError(error) {
    return { error }
  }

  componentDidCatch(error, info) {
    console.error(`The ${this.props.what} crashed`, error, info.componentStack)
  }

  render() {
    if (!this.state.error) return this.props.children
    return (
      <article className="card layer-error" role="alert">
        <h2 className="card-title">The {this.props.what} stopped working</h2>
        <p className="card-note">{this.state.error.message}</p>
        <button type="button" className="ghost-button" onClick={() => this.setState({ error: null })}>
          Try again
        </button>
      </article>
    )
  }
}
