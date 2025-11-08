import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';

// Define global interface
declare global {
  interface Window {
    SupportWidget: {
      init: (options: WidgetOptions) => void;
      destroy: () => void;
    }
  }
}

// Widget options interface
export interface WidgetOptions {
  shopId: string;
  apiKey?: string;
  theme?: 'light' | 'dark';
  position?: 'bottom-right' | 'bottom-left';
  [key: string]: any; // Allow for future extension
}

// Internal state to track widget instances
let widgetRoot: ReactDOM.Root | null = null;
let widgetContainer: HTMLElement | null = null;

// The widget object exposed to global scope
const SupportWidget = {
  /**
   * Initialize the support widget
   * @param options Configuration options for the widget
   */
  init: (options: WidgetOptions) => {
    try {
      // If widget is already initialized, clean it up first
      if (widgetContainer) {
        SupportWidget.destroy();
      }

      // Create container element
      widgetContainer = document.createElement('div');
      widgetContainer.id = 'support-widget-container';
      widgetContainer.style.position = 'fixed';
      widgetContainer.style.top = '0';
      widgetContainer.style.left = '0';
      widgetContainer.style.width = '100%';
      widgetContainer.style.height = '100%';
      widgetContainer.style.pointerEvents = 'none';
      widgetContainer.style.zIndex = '999999';
      document.body.appendChild(widgetContainer);

      // Create React root and render App
      widgetRoot = ReactDOM.createRoot(widgetContainer);
      widgetRoot.render(React.createElement(App, options));
      
      console.log('Support widget initialized with options:', options);
    } catch (error) {
      console.error('Failed to initialize support widget:', error);
    }
  },

  /**
   * Remove the widget from the DOM
   */
  destroy: () => {
    try {
      if (widgetRoot) {
        widgetRoot.unmount();
        widgetRoot = null;
      }
      
      if (widgetContainer && widgetContainer.parentNode) {
        widgetContainer.parentNode.removeChild(widgetContainer);
        widgetContainer = null;
      }
      
      console.log('Support widget destroyed');
    } catch (error) {
      console.error('Failed to destroy support widget:', error);
    }
  }
};

// Assign to window for global access
if (typeof window !== 'undefined') {
  window.SupportWidget = SupportWidget;
}

// Export for module environments
export default SupportWidget;
