// Port pairs are real; approximate game waypoints are not charted sailing directions.
// [latitude, longitude]. Near-port waypoints were checked against OSM water polygons.
const queensGate=[33.7225,-118.1838];
const honoluluMouth=[[21.267,-157.885],[21.290,-157.876],[21.2999,-157.8686],[21.304,-157.8679],[21.3075,-157.8696],[21.310,-157.8739],[21.312,-157.8768],[21.3144,-157.8795]];
export const SHIPPING_ROUTES=[
 {id:'PC101',name:'Pacific Meridian',kind:'container',length:164,beam:25,cruise:10.3,harbor:4.8,
  ports:['Long Beach','Honolulu'], source:'https://www.matson.com/matnav/services/hawaii.html',
  points:[[33.7552,-118.2165],[33.7500,-118.2177],[33.7447,-118.2163],[33.7412,-118.2170],
   [33.7360,-118.2100],[33.7300,-118.1920],[33.725,-118.1848],queensGate,[33.697,-118.182],[33.590,-118.235],
   [33.343,-118.11],[32.59,-118.14],[32.53,-119.08],[31.00,-126.00],[27.70,-138.00],[23.75,-150.00],[21.9,-154.5],[20.48,-155.95],[20.36,-156.40],[20.48,-157.10],[20.75,-157.60],[21.09,-157.86],
   ...honoluluMouth,[21.31515,-157.8847]]},
 {id:'HA204',name:'Island Relay',kind:'barge',length:107,beam:19,cruise:5.7,harbor:3.7,
  ports:['Honolulu','Kahului'], source:'https://htbyb.com/sailing-schedules/',
  points:[[21.3170,-157.8823],[21.3157,-157.8816],[21.3149,-157.8795],...honoluluMouth.toReversed(),
   [21.157,-157.713],[21.225,-157.48],[21.310,-157.00],[21.300,-156.73],[21.230,-156.55],[21.030,-156.463],
   [20.952,-156.451],[20.916,-156.463],[20.9030,-156.4710],[20.8981,-156.4721],[20.8945,-156.4721]]},
 {id:'EU310',name:'Channel Voyager',kind:'ferry',length:96,beam:17,cruise:9.0,harbor:4.1,region:'Europe',
  ports:['Dover','Calais'],source:'https://www.dfds.com/en/passenger-ferries/ferry-crossings/ferries-to-france/dover-calais',
  points:[[51.12343,1.3316],[51.1190,1.332],[51.107,1.353],[51.066,1.53],[51.010,1.748],[50.9765,1.832],[50.9697,1.8435],[50.9683,1.8520],[50.9692,1.8589]]},
 {id:'EA420',name:'Pearl Harbour Ferry',kind:'ferry',length:38,beam:9,cruise:5.1,harbor:3.4,region:'East Asia',
  ports:['Central Pier','Tsim Sha Tsui'],source:'https://www.starferry.com.hk/en/service',
  points:[[22.28713,114.16069],[22.28793,114.16110],[22.29025,114.16548],[22.29263,114.16869],[22.29308,114.16882]]},
 {id:'AF550',name:'Table Bay Runner',kind:'ferry',length:44,beam:10,cruise:7.8,harbor:3.5,region:'Southern Africa',
  ports:['Cape Town Waterfront','Robben Island'],source:'https://www.robben-island.org.za/tour-types/',
  points:[[-33.9026,18.4299],[-33.9000,18.4314],[-33.8986,18.4341],[-33.8977,18.4352],[-33.8968,18.4352],[-33.891,18.430],[-33.883,18.4235],[-33.836,18.407],[-33.8068,18.3880],[-33.8045,18.3825],[-33.8053,18.3802]]},
 {id:'OC630',name:'Harbour Southern Cross',kind:'ferry',length:64,beam:13,cruise:6.7,harbor:3.8,region:'Oceania',
  ports:['Circular Quay','Manly'],source:'https://transportnsw.info/routes/details/sydney-ferries/f1/090F1',
  points:[[-33.86040,151.21091],[-33.85625,151.21114],[-33.85365,151.2185],[-33.8529,151.2368],[-33.8546,151.2480],
   [-33.8469,151.2635],[-33.837,151.2754],[-33.831,151.2757],[-33.8156,151.2825],[-33.8013,151.2809],[-33.79995,151.2832]]}
,
 {id:'LA740',name:'Chiloé Crossing',kind:'ferry',length:51,beam:12,cruise:6.5,harbor:3.5,region:'South America',
  ports:['Pargua','Chacao'],source:'https://www.transmarchilay.cl/nuestra-ruta/',
  points:[[-41.79345,-73.4594],[-41.800,-73.4605],[-41.818,-73.486],[-41.8287,-73.5108],[-41.83075,-73.51190]]}
];
