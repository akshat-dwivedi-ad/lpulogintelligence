import React from "react";
import { AlertTriangle } from "lucide-react";

export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  render() {
    if (this.state.error) {
      return (
        <main className="mx-auto max-w-xl p-8">
          <div className="panel">
            <AlertTriangle className="mb-3 text-amber-600" />
            <h1 className="section-title">This page could not be displayed</h1>
            <p className="mt-2 text-sm text-slate-600">{this.state.error.message}</p>
            <button className="primary-button mt-5" onClick={() => window.location.reload()}>Reload page</button>
          </div>
        </main>
      );
    }
    return this.props.children;
  }
}
