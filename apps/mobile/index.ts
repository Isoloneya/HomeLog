import "react-native-url-polyfill/auto";
import { registerRootComponent } from "expo";
import { setNotificationHandler } from "expo-notifications";
import App from "./app/App";

setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

registerRootComponent(App);
