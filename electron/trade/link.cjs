// O caminho entre os launchers: os mesmos recados por vários retransmissores públicos e gratuitos ao mesmo tempo, sem conta.
// Basta um em comum. Eles só veem recados cifrados e as ofertas do GTS, que são públicas.
const { connectBroker } = require('./mqtt.cjs');

const BROKERS = [{ host: 'broker.emqx.io', port: 8883 }, { host: 'broker.hivemq.com', port: 8883 }, { host: 'test.mosquitto.org', port: 8886 }];

function createLink(brokers, { onMessage, onReady, onChange }) {
  let settling = null;
  const links = brokers.map(broker => connectBroker(broker, {
    onMessage,
    onState: on => {
      onChange();
      if (!on) return;
      // Cada um que volta precisa dos recados que ainda valem; vários juntos contam uma vez só.
      clearTimeout(settling);
      settling = setTimeout(onReady, 400);
    },
  }));
  return {
    get ready() { return links.some(link => link.ready); },
    subscribe: topic => { for (const link of links) link.subscribe(topic); },
    unsubscribe: topic => { for (const link of links) link.unsubscribe(topic); },
    publish: (topic, data, retain) => { for (const link of links) link.publish(topic, data, retain); },
    close: () => { clearTimeout(settling); for (const link of links) link.close(); },
  };
}

module.exports = { BROKERS, createLink };
