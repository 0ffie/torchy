const React = require("react");
const { AppRegistry, Text, View } = require("react-native");

function MinimalStartupApp() {
  const [firstRenderCompleted, setFirstRenderCompleted] = React.useState(false);

  React.useEffect(() => {
    setFirstRenderCompleted(true);
  }, []);

  return React.createElement(
    View,
    {
      style: {
        alignItems: "center",
        backgroundColor: "#0B132B",
        flex: 1,
        justifyContent: "center",
        padding: 24,
      },
    },
    React.createElement(
      Text,
      {
        style: {
          color: "#FFFFFF",
          fontSize: 24,
          fontWeight: "700",
          textAlign: "center",
        },
      },
      "Torchy startup test",
    ),
    React.createElement(
      Text,
      {
        style: {
          color: "#FFFFFF",
          fontSize: 16,
          marginTop: 12,
          opacity: 0.8,
          textAlign: "center",
        },
      },
      firstRenderCompleted
        ? "STARTUP_003_FIRST_RENDER"
        : "STARTUP_002_ROOT_BEGIN",
    ),
  );
}

AppRegistry.registerComponent("main", () => MinimalStartupApp);