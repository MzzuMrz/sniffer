/* A view that throws shows a short message and a way back, instead of taking the page down with it. */
import { Component } from "react";

export class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { failed: false };
  }

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidUpdate(prev) {
    /* A new module or a new case is a fresh start. */
    if (this.state.failed && prev.resetKey !== this.props.resetKey) this.setState({ failed: false });
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="boundary" role="alert">
        <span className="st unverified">error</span>
        <span>This part could not be shown. The rest of the case still works.</span>
        <button className="btn ghost small" type="button" onClick={() => this.setState({ failed: false })}>Try again</button>
      </div>
    );
  }
}
