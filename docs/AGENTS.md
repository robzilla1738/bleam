# Letting an agent in

An agent, such as Claude, can use Circulate for you: find something for a rainy evening and put it on the living room TV, make a playlist, invite a friend, or add a folder of films and correct what was read wrong. Circulate speaks the [Model Context Protocol](https://modelcontextprotocol.io), which most agents know.

## Connect one

**By address.** Open your own page in Circulate, choose *Connect an agent*, and copy the address, such as `http://192.168.1.20:8420/mcp`. Add it to your agent as an MCP server. The agent sends you back to Circulate, where you say how far it may go. In Claude Code:

```sh
claude mcp add --transport http circulate http://192.168.1.20:8420/mcp
```

An agent that runs in the cloud can only reach an address that is open to the internet, and most insist on HTTPS. [Reaching it from outside](HOSTING.md#reaching-it-from-outside) says how to get one.

**With a key.** If your agent asks for a key or a header, choose *It needs a key*. The key goes in a header:

```sh
claude mcp add --transport http circulate http://192.168.1.20:8420/mcp --header "Authorization: Bearer circulate_…"
```

**As a program.** Some agents only start programs on the same computer. `circulate mcp` is one, and passes everything on to your server. It needs a key:

```json
{
  "mcpServers": {
    "circulate": {
      "command": "/opt/circulate/circulate",
      "args": ["mcp", "--server", "http://192.168.1.20:8420"],
      "env": { "CIRCULATE_KEY": "circulate_…" }
    }
  }
}
```

## How far it may go

| | It can |
|---|---|
| **Look around** | Search, read about titles, and see your list, history, playlists and devices |
| **Use it for you** | Also play and control what plays on your devices, start watching together, keep your list, your history and your playlists, and sign out a device |
| **Run the server** | Also add, change and remove libraries, correct titles, invite people and change what they see, share links, stop what someone plays, and change settings. Only the owner can allow this |

An agent never sees more than you do: your libraries and your age limit count for it too. It can't make keys for other agents or change your password.

Removing it on your page ends its access at once. Changing your password removes all of them.

## Playing on your devices

An agent can start something on any device where Circulate is open and you are signed in. A browser only starts a film by itself once someone has clicked in it. Until then the film waits, and the agent hears that it does.

The same works without an agent: whatever plays on one of your devices shows on the others, with a remote for it, and *Play on another device* on a title's page starts it there.

## Before you allow much

Agents can be talked into things by what they read, and a film's description is something they read. Give an agent no more than it needs, and keep its question before removing something or inviting someone switched on.
