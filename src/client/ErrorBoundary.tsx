import { Component, type ReactNode } from 'react';

/** Last line of defence: a render error shows a short note instead of a blank post. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  override componentDidCatch(error: unknown) {
    console.error(error);
  }

  override render() {
    if (!this.state.failed) return this.props.children;
    return (
      <main className="grid h-full place-items-center p-4 text-center" role="alert">
        <p className="text-[17px] font-semibold">Something went wrong. Reload the post.</p>
      </main>
    );
  }
}
